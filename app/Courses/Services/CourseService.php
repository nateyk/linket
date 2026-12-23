<?php

namespace App\Courses\Services;

use App\Courses\Models\Chapter;
use App\Courses\Models\Course;
use App\Courses\Models\Lesson;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\ProductQuota;
use App\Storefront\ProductReviewHistory;
use App\Storefront\ProductSettings;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class CourseService
{
    public function ensureForProduct(DigitalProduct $product): Course
    {
        return Course::firstOrCreate(
            ['digital_product_id' => $product->id],
            ['instructor_user_id' => $product->user_id]
        );
    }

    public function publish(Course $course, ?User $actor = null): Course
    {
        return DB::transaction(function () use ($course, $actor): Course {
            $quota = app(ProductQuota::class);
            $creatorId = (int) DigitalProduct::query()
                ->whereKey($course->digital_product_id)
                ->value('user_id');
            if ($actor !== null) {
                abort_unless($creatorId === $actor->id, 403);
            }
            $creator = $quota->lockCreator($creatorId);
            $product = DigitalProduct::query()->lockForUpdate()->findOrFail($course->digital_product_id);
            if ($actor !== null) {
                abort_unless($product->user_id === $actor->id, 403);
            }
            $course = Course::query()->lockForUpdate()->findOrFail($course->id);

            $requiresReview = false;
            $targetStatus = $product->status;
            if (in_array($product->status, ['draft', 'rejected'], true)) {
                $requiresReview = $this->requiresReviewForPublication($product);
                $targetStatus = $requiresReview ? 'pending_approval' : 'approved';
            }

            $quota->assertTransitionAllowed(
                $creator,
                $product,
                $targetStatus,
                targetCoursePublished: true,
            );
            $course->update(['published_at' => now()]);

            if (in_array($product->status, ['draft', 'rejected'], true)) {
                $this->submitForPublication($product, $actor, $requiresReview);
            }

            if ($actor !== null) {
                app(\App\Analytics\CreatorPublicationConversions::class)->authorizeSubmission($product);
            }
            app(\App\Analytics\CreatorPublicationConversions::class)->recordListing($product);

            return $course->fresh();
        }, 3);
    }

    private function requiresReviewForPublication(DigitalProduct $product): bool
    {
        $wasApproved = $product->approved_at !== null;
        $policy = app(ProductSettings::class);

        return $wasApproved
            ? $policy->updatingRequiresReviewForCourse()
            : $policy->addingRequiresReviewForCourse();
    }

    private function submitForPublication(DigitalProduct $product, ?User $actor, bool $requiresReview): void
    {
        $from = $product->status;
        $wasApproved = $product->approved_at !== null;
        $attributes = [
            'status' => $requiresReview ? 'pending_approval' : 'approved',
            'rejection_reason' => null,
        ];
        if (!$requiresReview) {
            $attributes['approved_at'] = now();
        }
        $product->update($attributes);

        app(ProductReviewHistory::class)->recordSubmission($product, $from, $wasApproved, $actor);
    }

    public function unpublish(Course $course): Course
    {
        return DB::transaction(function () use ($course): Course {
            $quota = app(ProductQuota::class);
            $creatorId = (int) DigitalProduct::query()
                ->whereKey($course->digital_product_id)
                ->value('user_id');
            $creator = $quota->lockCreator($creatorId);
            $product = DigitalProduct::query()->lockForUpdate()->findOrFail($course->digital_product_id);
            $course = Course::query()->lockForUpdate()->findOrFail($course->id);
            $quota->assertTransitionAllowed(
                $creator,
                $product,
                $product->status,
                targetCoursePublished: false,
            );
            $course->update(['published_at' => null]);
            // Keep product approved — visibility is course.published_at gated for published curriculum.
            return $course->fresh();
        });
    }

    /**
     * Re-review gate: any content change on an approved course queues the
     * product for review (sets review_requested_at) while leaving it approved
     * and the course published/sellable, unless the platform product policy
     * disables update reviews.
     * Mirrors the inline logic in CoursesController::update() and
     * DigitalProductMutationService::update(). Cosmetic-only changes
     * (chapter/lesson reordering) must NOT call this.
     */
    public function revertApprovalForContentChange(Course $course): void
    {
        if (!app(\App\Storefront\ProductSettings::class)->updatingRequiresReviewForCourse()) {
            return;
        }

        DB::transaction(function () use ($course): void {
            $product = DigitalProduct::query()->lockForUpdate()->find($course->digital_product_id);
            if (!$product || $product->status !== 'approved') {
                return;
            }

            $firstRequest = $product->review_requested_at === null;
            if ($firstRequest) {
                $product->update([
                    'review_requested_at' => now(),
                    'review_requested_by' => $product->user_id,
                ]);
            }

            app(ProductReviewHistory::class)->recordUpdate(
                $product,
                User::query()->find($product->user_id),
                ['course_content'],
                $firstRequest,
            );
        }, 3);
    }

    public function updateSettings(Course $course, array $data): Course {
        $course->update([
            'require_sequential_completion' => $data['require_sequential_completion'] ?? $course->require_sequential_completion,
        ]);

        // Keep instructor synced to product owner by default if not explicitly set.
        if (array_key_exists('instructor_user_id', $data)) {
            $course->update(['instructor_user_id' => $data['instructor_user_id']]);
        }

        return $course->fresh();
    }

    public function reorderChapters(Course $course, array $orderedIds): void
    {
        $existing = $course->chapters()->pluck('id')->all();
        $this->assertPermutation($existing, $orderedIds);

        DB::transaction(function () use ($orderedIds): void {
            foreach ($orderedIds as $index => $id) {
                Chapter::whereKey($id)->update(['sort_order' => $index]);
            }
        });
    }

    public function reorderLessons(Chapter $chapter, array $orderedIds): void
    {
        $existing = $chapter->lessons()->pluck('id')->all();
        $this->assertPermutation($existing, $orderedIds);

        DB::transaction(function () use ($orderedIds): void {
            foreach ($orderedIds as $index => $id) {
                Lesson::whereKey($id)->update(['sort_order' => $index]);
            }
        });
    }

    public function moveLesson(Lesson $lesson, int $targetChapterId, int $position = 0): Lesson
    {
        $target = Chapter::findOrFail($targetChapterId);
        abort_unless($target->course_id === $lesson->course_id, 422, 'Target chapter must belong to same course.');

        return DB::transaction(function () use ($lesson, $target, $position): Lesson {
            $sourceId = $lesson->chapter_id;
            $lesson->update(['chapter_id' => $target->id]);

            // Re-normalize sort_order for target chapter.
            $ids = $target->lessons()->orderBy('sort_order')->pluck('id')->all();
            // already includes moved lesson
            $ids = array_values(array_unique($ids));
            // Move moved id to requested position
            $ids = array_values(array_filter($ids, fn($id) => $id !== $lesson->id));
            array_splice($ids, max(0, min($position, count($ids))), 0, [$lesson->id]);
            foreach ($ids as $idx => $id) {
                Lesson::whereKey($id)->update(['sort_order' => $idx]);
            }

            // Reindex source chapter to close gap (contiguous 0..n-1)
            if ($sourceId !== $target->id) {
                Lesson::where('chapter_id', $sourceId)->orderBy('sort_order')->orderBy('id')->get()->each(function (Lesson $l, int $i): void {
                    if ($l->sort_order !== $i) {
                        $l->update(['sort_order' => $i]);
                    }
                });
            }

            return $lesson->fresh();
        });
    }

    public function duplicateLesson(Lesson $lesson): Lesson
    {
        return DB::transaction(function () use ($lesson): Lesson {
            $copy = $lesson->replicate();
            $copy->title = $lesson->title . ' (copy)';
            $copy->status = 'draft';
            $copy->sort_order = $lesson->sort_order + 1;
            $copy->save();

            // Shift following lessons
            Lesson::where('chapter_id', $lesson->chapter_id)
                ->where('sort_order', '>', $lesson->sort_order)
                ->whereKeyNot($copy->id)
                ->increment('sort_order');

            // Duplicate resources (shallow: same file_entry_id)
            foreach ($lesson->resources as $resource) {
                $resCopy = $resource->replicate();
                $resCopy->lesson_id = $copy->id;
                $resCopy->save();
            }

            return $copy;
        });
    }

    private function assertPermutation(array $existing, array $orderedIds): void
    {
        sort($existing);
        $sorted = $orderedIds;
        sort($sorted);
        abort_unless($existing === $sorted, 422, 'Reorder payload must contain exactly the existing IDs.');
    }

    /**
     * Return chapters with lessons eager-loaded and counts, ordered.
     */
    public function loadCurriculum(Course $course, bool $includeDrafts = true): Course
    {
        $query = $course->load([
            'chapters' => fn($q) => $q->orderBy('sort_order'),
            'chapters.lessons' => fn($q) => $q->orderBy('sort_order'),
            'chapters.lessons.resources.file',
            'chapters.lessons.videoFile',
        ]);

        if (!$includeDrafts) {
            // Filter to published lessons only — do not rely on frontend.
            $query->chapters->each(function (Chapter $chapter) {
                $chapter->setRelation('lessons', $chapter->lessons->filter(fn(Lesson $l) => $l->isPublished())->values());
            });
        }

        return $query;
    }

    public function publishedLessonIds(Course $course): Collection
    {
        return Lesson::where('course_id', $course->id)->where('status', 'published')->pluck('id');
    }
}
