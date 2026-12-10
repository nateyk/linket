<?php

namespace App\Storefront\Controllers;

use App\Storefront\Models\DigitalProduct;
use App\Entitlements\Entitlements;
use App\Storefront\DigitalProductMutationService;
use App\Storefront\ProductReviewHistory;
use App\Storefront\Resources\DigitalProductResource;
use App\Storefront\DigitalProductVisibility;
use App\Storefront\ProductSettings;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

class DigitalProductsController extends Controller
{
    public function __construct(private readonly DigitalProductMutationService $mutations) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate([
            'search' => ['nullable', 'string', 'max:160'],
            'status' => ['nullable', 'in:draft,pending_approval,approved,rejected,archived'],
            'sort' => ['nullable', 'in:latest,oldest,title,sales,-sales,revenue,-revenue'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $perPage = min(max((int) ($data['per_page'] ?? 15), 1), 100);
        $query = DigitalProduct::query()
            ->where('workspace_id', ActiveWorkspace::get()->id)
            ->where('user_id', $request->user()->id)
            ->withCount([
                'orders as sales_count' => fn (Builder $builder): Builder => $builder->where('status', 'paid'),
            ])
            ->withSum([
                'orders as gross_revenue_cents' => fn (Builder $builder): Builder => $builder->where('status', 'paid'),
            ], 'gross_amount_cents')
            ->with(['files', 'cover', 'biolinks', 'course', 'samples.file']);

        if (($search = trim((string) ($data['search'] ?? ''))) !== '') {
            $query->where(function (Builder $builder) use ($search): void {
                $builder->where('title', 'like', '%'.$search.'%')
                    ->orWhere('description', 'like', '%'.$search.'%');
            });
        }

        if (!empty($data['status'])) {
            $query->where('status', $data['status']);
        }

        match ($data['sort'] ?? 'latest') {
            'oldest' => $query->oldest(),
            'title' => $query->orderBy('title'),
            'sales' => $query->orderBy('sales_count')->orderByDesc('id'),
            '-sales' => $query->orderByDesc('sales_count')->orderByDesc('id'),
            'revenue' => $query->orderBy('gross_revenue_cents')->orderByDesc('id'),
            '-revenue' => $query->orderByDesc('gross_revenue_cents')->orderByDesc('id'),
            default => $query->latest(),
        };

        return DigitalProductResource::collection($query->paginate($perPage));
    }
    public function show(Request $request, DigitalProduct $digitalProduct) { $this->assertOwner($digitalProduct, $request); return new DigitalProductResource($digitalProduct->load(['files', 'cover', 'biolinks', 'course', 'samples.file'])); }

    public function store(Request $request)
    {
        $data = $this->validated($request);
        $creator = $request->user();
        $entitlements = app(Entitlements::class);
        abort_unless($entitlements->enabled($creator, 'course_creation_enabled') || ($data['type'] ?? 'digital') !== 'course', 403, __('Course creation is not enabled for your plan.'));
        $this->enforceProductLimitForType(
            $entitlements,
            $data['price_cents'],
            $data['type'] ?? 'digital',
            $creator,
            null,
        );

        $product = $this->mutations->create(
            $data,
            $creator,
            $entitlements->limit($creator, 'max_upload_bytes'),
        );

        return (new DigitalProductResource($product))->response()->setStatusCode(201);
    }

    public function update(Request $request, DigitalProduct $digitalProduct)
    {
        $this->assertOwner($digitalProduct, $request);
        $data = $this->validated($request, $digitalProduct);
        $creator = $request->user();
        $entitlements = app(Entitlements::class);
        $effectiveType = $data['type'] ?? $digitalProduct->type ?? 'digital';
        abort_unless($entitlements->enabled($creator, 'course_creation_enabled') || $effectiveType !== 'course', 403, __('Course creation is not enabled for your plan.'));
        $this->enforceProductLimitForType($entitlements, $data['price_cents'], $effectiveType, $creator, $digitalProduct);

        $product = $this->mutations->update(
            $digitalProduct,
            $data,
            $entitlements->limit($creator, 'max_upload_bytes'),
            $creator,
            $data['ai_copy_source_fingerprint'] ?? null,
        );

        return new DigitalProductResource($product);
    }

    public function saveDraft(Request $request, DigitalProduct $digitalProduct)
    {
        $this->assertOwner($digitalProduct, $request);
        $data = $this->validatedDraft($request, $digitalProduct);
        $creator = $request->user();
        $entitlements = app(Entitlements::class);
        $effectiveType = $data['type'] ?? $digitalProduct->type ?? 'digital';
        abort_unless($entitlements->enabled($creator, 'course_creation_enabled') || $effectiveType !== 'course', 403, __('Course creation is not enabled for your plan.'));
        $this->enforceProductLimitForType($entitlements, $data['price_cents'] ?? (int) $digitalProduct->price_cents, $effectiveType, $creator, $digitalProduct);

        $product = $this->mutations->update(
            $digitalProduct,
            $data,
            $entitlements->limit($creator, 'max_upload_bytes'),
            $creator,
            $data['ai_copy_source_fingerprint'] ?? null,
        );

        return new DigitalProductResource($product);
    }

    public function submit(Request $request, DigitalProduct $digitalProduct)
    {
        $product = DB::transaction(function () use ($request, $digitalProduct): DigitalProduct {
            $product = DigitalProduct::query()->lockForUpdate()->findOrFail($digitalProduct->id);
            $this->assertOwner($product, $request);
            abort_unless(
                in_array($product->status, ['draft', 'rejected'], true),
                422,
                __('Only draft or rejected products can be submitted for review.'),
            );

            $policy = app(ProductSettings::class);
            // A draft may hold a sub-minimum price (draft saves skip the price
            // policy so keystroke autosaves never 422). Submission is the
            // backstop: a product below the minimum, or a free product when
            // free products are disabled, cannot go to review/live.
            $policy->enforcePricePolicy((int) $product->price_cents);
            $wasApproved = $product->approved_at !== null;
            $requiresReview = $this->prepareSubmission($product, $policy, $wasApproved);
            $from = $product->status;

            $attributes = [
                'status' => $requiresReview ? 'pending_approval' : 'approved',
                'rejection_reason' => null,
            ];
            if (!$requiresReview) {
                $attributes['approved_at'] = now();
            }
            $product->update($attributes);

            app(ProductReviewHistory::class)->recordSubmission($product, $from, $wasApproved, $request->user());

            return $product->fresh();
        }, 3);

        return new DigitalProductResource($product->isCourse() ? $product->load(['course', 'cover']) : $product);
    }

    private function prepareSubmission(DigitalProduct $product, ProductSettings $policy, bool $wasApproved): bool
    {
        if (!$product->isCourse()) {
            abort_if($product->files()->doesntExist(), 422, __('Add at least one downloadable file before submitting.'));

            return $wasApproved ? $policy->updatingRequiresReview() : $policy->addingRequiresReview();
        }

        $courses = app(\App\Courses\Services\CourseService::class);
        $course = $product->course ?? $courses->ensureForProduct($product);
        $hasPublishedWithContent = \App\Courses\Models\Lesson::where('course_id', $course->id)
            ->where('status', 'published')
            ->get()
            ->contains(fn ($lesson) => $lesson->hasContent());
        abort_unless(
            $course->chapters()->exists() && $hasPublishedWithContent,
            422,
            __('Add at least one chapter and one published lesson with content before submitting.'),
        );
        $course->update(['published_at' => now()]);

        return $wasApproved ? $policy->updatingRequiresReviewForCourse() : $policy->addingRequiresReviewForCourse();
    }

    public function duplicate(Request $request, DigitalProduct $digitalProduct): \Illuminate\Http\JsonResponse
    {
        $this->assertOwner($digitalProduct, $request);
        $creator = $request->user();
        $entitlements = app(Entitlements::class);
        $this->enforceProductLimitForType(
            $entitlements,
            (int) $digitalProduct->price_cents,
            $digitalProduct->type ?? 'digital',
            $creator,
            null,
        );

        $copy = $this->mutations->duplicate(
            $digitalProduct,
            $creator,
            $entitlements->limit($creator, 'max_upload_bytes'),
        );

        return (new DigitalProductResource($copy))->response()->setStatusCode(201);
    }

    public function archive(Request $request, DigitalProduct $digitalProduct): DigitalProductResource
    {
        $this->assertOwner($digitalProduct, $request);
        abort_if($digitalProduct->status === 'archived', 422, __('This product is already archived.'));

        $from = $digitalProduct->status;
        DB::transaction(function () use ($digitalProduct, $from, $request): void {
            app(DigitalProductVisibility::class)->sync($digitalProduct, []);
            $digitalProduct->update([
                'status' => 'archived',
                'review_requested_at' => null,
                'review_requested_by' => null,
            ]);
            app(ProductReviewHistory::class)->record(
                $digitalProduct,
                'archived',
                $from,
                'archived',
                $request->user(),
                'creator',
            );
        });

        return new DigitalProductResource($digitalProduct->fresh()->load(['files', 'cover', 'biolinks', 'course', 'samples.file']));
    }

    public function unarchive(Request $request, DigitalProduct $digitalProduct): DigitalProductResource
    {
        $this->assertOwner($digitalProduct, $request);
        abort_unless($digitalProduct->status === 'archived', 422, __('Only archived products can be restored to draft.'));

        DB::transaction(function () use ($digitalProduct, $request): void {
            $this->enforceProductLimitForType(
                app(Entitlements::class),
                (int) $digitalProduct->price_cents,
                $digitalProduct->type ?? 'digital',
                $request->user(),
                null,
            );
            $digitalProduct->update([
                'status' => 'draft',
                'rejection_reason' => null,
                'approved_at' => null,
                'review_requested_at' => null,
                'review_requested_by' => null,
            ]);
            app(ProductReviewHistory::class)->record(
                $digitalProduct,
                'unarchived',
                'archived',
                'draft',
                $request->user(),
                'creator',
            );
        });

        return new DigitalProductResource($digitalProduct->fresh()->load(['files', 'cover', 'biolinks', 'course', 'samples.file']));
    }

    public function destroy(Request $request, DigitalProduct $digitalProduct)
    {
        $this->assertOwner($digitalProduct, $request);
        abort_if(
            $digitalProduct->orders()->whereIn('status', ['paid', 'fulfilled'])->exists(),
            409,
            __('Products with paid orders cannot be deleted. Archive them instead so buyers keep their downloads.'),
        );

        app(DigitalProductVisibility::class)->sync($digitalProduct, []);
        $digitalProduct->delete();

        return response()->noContent();
    }

    private function validated(Request $request, ?DigitalProduct $existing = null): array
    {
        $type = $request->input('type', $existing?->type ?? 'digital');
        $isCourse = $type === 'course';
        $rules = [
            ...\App\Core\Seo\ProductSearchOverrides::rules(),
            'title' => 'required|string|max:160', 'description' => 'nullable|string|max:20000', 'price_cents' => 'required|integer|min:0',
            'currency' => 'nullable|in:etb,ETB', 'cover_file_entry_id' => 'nullable|integer|exists:file_entries,id',
            'type' => 'nullable|in:digital,ebook,audio,course',
            'ai_copy_draft_id' => ['uuid', 'required_with:ai_copy_draft_version'],
            'ai_copy_draft_version' => ['integer', 'min:0', 'required_with:ai_copy_draft_id'],
            'ai_copy_source_fingerprint' => ['required_with:ai_copy_draft_id', 'string', 'regex:/\\A[a-f0-9]{64}\\z/'],
            'biolink_ids' => 'nullable|array', 'biolink_ids.*' => 'integer|distinct|exists:biolinks,id',
            'sample_file_ids' => 'sometimes|array',
            'sample_file_ids.*' => 'integer|distinct|exists:file_entries,id',
            'sample_titles' => 'sometimes|array',
            'sample_titles.*' => 'nullable|string|max:160',
            'sample_durations' => 'sometimes|array',
            'sample_durations.*' => 'nullable|integer|min:0|max:86400000',
        ];
        if ($isCourse) {
            $rules['file_ids'] = 'nullable|array';
            $rules['file_ids.*'] = 'integer|distinct|exists:file_entries,id';
        } else {
            $rules['file_ids'] = 'required|array|min:1';
            $rules['file_ids.*'] = 'integer|distinct|exists:file_entries,id';
        }
        $data = $request->validate($rules);
        app(\App\Storefront\ProductSettings::class)->enforcePricePolicy($data['price_cents']);

        return $data;
    }

    /** Draft autosave rules: relax exactly validated()'s two hard requirements
     *  (title required, file_ids min:1) and skip ProductSettings::enforcePricePolicy —
     *  price policy is enforced by update()/submit(), not by keystroke saves. */
    private function validatedDraft(Request $request, DigitalProduct $existing): array
    {
        $data = $request->validate([
            ...\App\Core\Seo\ProductSearchOverrides::rules(),
            'title' => 'sometimes|nullable|string|max:160',
            'description' => 'sometimes|nullable|string|max:20000',
            'price_cents' => 'sometimes|nullable|integer|min:0',
            'currency' => 'sometimes|nullable|in:etb,ETB',
            'cover_file_entry_id' => 'sometimes|nullable|integer|exists:file_entries,id',
            'type' => 'sometimes|nullable|in:digital,ebook,audio,course',
            'ai_copy_draft_id' => ['uuid', 'required_with:ai_copy_draft_version'],
            'ai_copy_draft_version' => ['integer', 'min:0', 'required_with:ai_copy_draft_id'],
            'ai_copy_source_fingerprint' => ['required_with:ai_copy_draft_id', 'string', 'regex:/\\A[a-f0-9]{64}\\z/'],
            'file_ids' => 'sometimes|nullable|array',
            'file_ids.*' => 'integer|distinct|exists:file_entries,id',
            'biolink_ids' => 'sometimes|nullable|array',
            'biolink_ids.*' => 'integer|distinct|exists:biolinks,id',
            'sample_file_ids' => 'sometimes|array',
            'sample_file_ids.*' => 'integer|distinct|exists:file_entries,id',
            'sample_titles' => 'sometimes|array',
            'sample_titles.*' => 'nullable|string|max:160',
            'sample_durations' => 'sometimes|array',
            'sample_durations.*' => 'nullable|integer|min:0|max:86400000',
        ]);
        // Drop nulls so partial saves keep existing column values; KEEP 0 and [] (meaningful).
        return array_filter($data, static fn ($v) => $v !== null)
            + \Illuminate\Support\Arr::only($data, ['seo_title', 'seo_description']);
    }

    private function enforceProductLimitForType(
        Entitlements $entitlements,
        int $priceCents,
        string $type,
        \App\Models\User $creator,
        ?DigitalProduct $existing,
    ): void {
        $query = DigitalProduct::query()
            ->where('workspace_id', ActiveWorkspace::get()->id)
            ->where('user_id', $creator->id)
            ->where('status', '!=', 'archived');
        $isCourse = $type === 'course';
        $sameBucket = $existing !== null
            && $existing->status !== 'archived'
            && $existing->isCourse() === $isCourse;
        $planName = $entitlements->planFor($creator)?->name ?? 'plan';

        if ($isCourse) {
            if (!$sameBucket) {
                abort_unless($entitlements->enabled($creator, 'course_creation_enabled'), 403, __('Course creation is not enabled for your plan.'));
                $this->assertQuota(
                    $query->where('type', 'course'),
                    $entitlements->limit($creator, 'max_courses'),
                    $planName,
                    "You've reached your :plan limit of :count courses.",
                );
            }
            return;
        }

        $query->where(fn (Builder $q) => $q->where('type', '!=', 'course')->orWhereNull('type'));
        if (!$sameBucket) {
            $this->assertQuota(clone $query, $entitlements->limit($creator, 'max_products'), $planName, "You've reached your :plan limit of :count digital products.");
        }

        $isFree = $priceCents <= 0;
        if ($sameBucket && (($existing->price_cents <= 0) === $isFree)) {
            return;
        }
        $this->assertQuota(
            $query->where('price_cents', $isFree ? '<=' : '>', 0),
            $entitlements->limit($creator, $isFree ? 'max_free_products' : 'max_paid_products'),
            $planName,
            $isFree ? "You've reached your :plan limit of :count free products." : "You've reached your :plan limit of :count paid products.",
        );
    }

    private function assertQuota(Builder $query, ?int $limit, string $planName, string $message): void
    {
        abort_if($limit !== null && $query->count() >= $limit, 422, __($message, ['plan' => $planName, 'count' => $limit]));
    }

    private function assertOwner(DigitalProduct $product, Request $request): void
    {
        abort_unless(
            $product->workspace_id === ActiveWorkspace::get()->id &&
                $product->user_id === $request->user()->id,
            403,
        );
    }
}
