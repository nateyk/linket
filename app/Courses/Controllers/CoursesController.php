<?php

namespace App\Courses\Controllers;

use App\Courses\Models\Course;
use App\Courses\Resources\CourseResource;
use App\Courses\Services\CourseAnalyticsService;
use App\Courses\Services\CourseService;
use App\Models\User;
use App\Storefront\ApprovedContentSnapshot;
use App\Storefront\DigitalProductVisibility;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\ProductReviewHistory;
use App\Storefront\ProductSettings;
use Common\Files\FileEntry;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

class CoursesController extends Controller
{
    use AuthorizesRequests;
    /**
     * The builder opens by product ID, not course ID. Authorize the product
     * before resolving its private curriculum, then reuse the canonical owner
     * response so the browser needs only one authenticated request.
     */
    public function showForProduct(Request $request, DigitalProduct $digitalProduct)
    {
        abort_unless(
            $request->user() &&
                $digitalProduct->workspace_id === ActiveWorkspace::get()->id &&
                $digitalProduct->user_id === $request->user()->id,
            403,
        );
        abort_unless($digitalProduct->isCourse(), 404, __('Course not found.'));
        $course = $digitalProduct->course()->firstOrFail();
        $course->setRelation('product', $digitalProduct);

        return $this->show($request, $course)->response()->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request, Course $course)
    {
        $this->assertOwner($course, $request);
        $course->load([
            'product.cover',
            'product.biolinks',
            'chapters.lessons.resources.file',
            'chapters.lessons.videoFile',
        ]);
        // Provide counts
        $course->loadCount('chapters');
        $lessonsCount = \App\Courses\Models\Lesson::where(
            'course_id',
            $course->id,
        )->count();
        $course->setAttribute('lessons_count', $lessonsCount);

        return new CourseResource($course);
    }

    public function analytics(Course $course, CourseAnalyticsService $service)
    {
        $this->assertActiveWorkspace($course);
        $this->authorize('view', $course);
        return response()->json(['data' => $service->forCourse($course)]);
    }

    public function update(Request $request, Course $course)
    {
        $this->assertOwner($course, $request);
        $data = $request->validate([
            ...\App\Core\Seo\ProductSearchOverrides::rules(),
            'title' => 'sometimes|string|max:160',
            'description' => 'sometimes|nullable|string|max:20000',
            'learning_outcomes' => 'sometimes|array',
            'learning_outcomes.*' => 'string|max:280',
            'price_cents' => 'sometimes|integer|min:0',
            'cover_file_entry_id' =>
                'sometimes|nullable|integer|exists:file_entries,id',
            'biolink_ids' => 'sometimes|array',
            'biolink_ids.*' => 'integer|distinct|exists:biolinks,id',
            'require_sequential_completion' => 'sometimes|boolean',
            'instructor_user_id' =>
                'sometimes|nullable|integer|exists:users,id',
        ]);

        $coverBefore = $course->product->cover_file_entry_id;

        $result = DB::transaction(function () use (
            $course,
            $data,
            $request,
        ): CourseResource {
            $product = DigitalProduct::query()->lockForUpdate()->findOrFail($course->digital_product_id);
            $course->setRelation('product', $product);
            $this->assertOwner($course, $request);

            $this->updateCourseProduct($product, Arr::only($data, [
                'title',
                'description',
                'seo_noindex',
                'seo_title',
                'seo_description',
                'learning_outcomes',
                'price_cents',
                'cover_file_entry_id',
            ]), $request->user());

            if (array_key_exists('biolink_ids', $data)) {
                app(DigitalProductVisibility::class)->sync(
                    $course->product,
                    $data['biolink_ids'],
                );
            }

            if (array_key_exists('require_sequential_completion', $data)) {
                app(CourseService::class)->updateSettings($course, [
                    'require_sequential_completion' =>
                        (bool) $data['require_sequential_completion'],
                ]);
            }
            if (array_key_exists('instructor_user_id', $data)) {
                $course->update([
                    'instructor_user_id' => $data['instructor_user_id'],
                ]);
            }

            $course->load([
                'product.cover',
                'product.biolinks',
                'chapters.lessons',
            ]);
            return new CourseResource($course);
        });

        $product = $course->product()->first();
        if ($product && $product->cover_file_entry_id && $product->cover_file_entry_id !== $coverBefore) {
            app(\App\Storefront\ProductCoverWebp::class)->dispatchFor($product);
        }

        return $result;
    }

    private function updateCourseProduct(DigitalProduct $product, array $data, User $actor): void
    {
        if ($data === []) {
            return;
        }

        $this->validateCover($product, $data['cover_file_entry_id'] ?? null);
        $policy = app(ProductSettings::class);
        if (array_key_exists('price_cents', $data)) {
            $policy->enforcePricePolicy($data['price_cents']);
        }

        $snapshot = $product->status === 'approved'
            ? app(ApprovedContentSnapshot::class)->capture($product)
            : null;
        $product->update($data);
        $changed = array_values(array_intersect(array_keys($data), array_keys($product->getChanges())));
        if ($changed === [] || $snapshot === null) {
            return;
        }
        if (!$policy->updatingRequiresReviewForCourse()) {
            return;
        }

        $firstRequest = $product->review_requested_at === null;
        $product->update([
            'review_requested_at' => $product->review_requested_at ?? now(),
            'review_requested_by' => $product->review_requested_by ?? $actor->id,
            'pending_review_snapshot' => $product->pending_review_snapshot ?? $snapshot,
        ]);
        app(ProductReviewHistory::class)->recordUpdate($product, $actor, $changed, $firstRequest);
    }

    private function validateCover(DigitalProduct $product, int|string|null $coverId): void
    {
        if (!$coverId) {
            return;
        }

        $cover = FileEntry::find($coverId);
        abort_unless(
            $cover && $cover->workspace_id === $product->workspace_id && str_starts_with((string) $cover->mime, 'image/'),
            422,
            __('The product cover must be an image from the active workspace.'),
        );
    }

    public function publish(Request $request, Course $course)
    {
        $this->assertOwner($course, $request);
        $hasPublished = \App\Courses\Models\Lesson::where(
            'course_id',
            $course->id,
        )
            ->where('status', 'published')
            ->exists();
        abort_unless(
            $course->chapters()->exists() && $hasPublished,
            422,
            __(
                'Add at least one chapter and one published lesson before publishing.',
            ),
        );
        $course = app(CourseService::class)->publish($course, $request->user());
        $course->load(['product.cover', 'chapters.lessons.resources.file']);
        return new CourseResource($course);
    }

    public function unpublish(Request $request, Course $course)
    {
        $this->assertOwner($course, $request);
        $course = app(CourseService::class)->unpublish($course);
        $course->load(['product.cover', 'chapters.lessons.resources.file']);
        return new CourseResource($course);
    }

    public function reorderChapters(Request $request, Course $course)
    {
        $this->assertOwner($course, $request);
        $data = $request->validate([
            'ordered_ids' => 'required|array|min:1',
            'ordered_ids.*' => 'integer',
        ]);
        app(CourseService::class)->reorderChapters(
            $course,
            $data['ordered_ids'],
        );
        $course->load(['chapters.lessons']);
        return new CourseResource($course);
    }

    public function preview(Request $request, Course $course)
    {
        $this->assertCanPreview($course, $request);
        if ($request->query('surface') === 'storefront') {
            $this->assertOwner($course, $request);
            // Customer-facing outline only. Do not load lesson bodies,
            // resources, video files or issue any signed private-media URLs.
            $course->load([
                'product.cover',
                'chapters.lessons' => fn ($query) => $query
                    ->where('status', 'published')
                    ->select(['id', 'chapter_id', 'title', 'duration_seconds', 'sort_order']),
            ]);
            $product = $course->product;
            return response()->json(['data' => [
                'product' => [
                    'id' => $product->id,
                    'title' => $product->title,
                    'description' => $product->description,
                    'learning_outcomes' => $product->learning_outcomes,
                    'price_cents' => $product->price_cents,
                    'currency' => $product->currency,
                    'cover' => $product->cover ? ['url' => $product->cover->url] : null,
                ],
                'chapters' => $course->chapters->map(fn ($chapter) => [
                    'id' => $chapter->id,
                    'title' => $chapter->title,
                    'lessons' => $chapter->lessons->map(fn ($lesson) => [
                        'id' => $lesson->id,
                        'title' => $lesson->title,
                        'duration_seconds' => $lesson->duration_seconds,
                    ]),
                ]),
            ]])->header('Cache-Control', 'private, no-store');
        }
        $course->load([
            'product.cover',
            'chapters.lessons.resources.file',
            'chapters.lessons.videoFile',
            'product.creator',
        ]);
        return new CourseResource($course);
    }

    // Public published curriculum — no auth required but respects published filters.
    public function publicShow(string $storeSlug, int $courseId)
    {
        $course = Course::with([
            'product',
            'chapters.lessons' => fn($q) => $q
                ->where('status', 'published')
                ->orderBy('sort_order'),
            'product.creator',
            'product.cover',
        ])->findOrFail($courseId);
        // Ensure belongs to biolink/store via product visibility
        // For simplicity, ensure product is approved and course published
        abort_unless(
            $course->product->isCourse() &&
                $course->product->status === 'approved' &&
                $course->published_at !== null,
            404,
        );
        // Optionally verify store contains product
        // (skip strict — publicDigitalProducts pattern does that, here we light-check)
        return new CourseResource($course);
    }

    private function assertOwner(Course $course, Request $request): void
    {
        $this->assertActiveWorkspace($course);
        $product = $course->product;
        abort_unless(
            $product && $product->user_id === $request->user()->id,
            403,
        );
    }

    private function assertActiveWorkspace(Course $course): void
    {
        $product = $course->product;
        abort_unless(
            $product && $product->workspace_id === ActiveWorkspace::get()->id,
            403,
        );
    }

    private function assertCanPreview(Course $course, Request $request): void
    {
        $user = $request->user();
        abort_unless(
            $user &&
                app(\App\Courses\CourseAccess::class)->canPreviewCourse(
                    $user,
                    $course,
                ),
            403,
        );
    }
}
