<?php

namespace App\Storefront\Controllers;

use App\Storefront\Models\DigitalProduct;
use App\Entitlements\Entitlements;
use App\Storefront\DigitalProductMutationService;
use App\Storefront\ProductQuota;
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
        if (($data['type'] ?? null) === \App\TelegramAccess\TelegramAccessGrantService::PRODUCT_TYPE) {
            app(\App\TelegramAccess\TelegramOfferService::class)->verifyNewOffer($creator, ActiveWorkspace::get()->id, $data);
        }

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
        return $this->updateProduct($request, $digitalProduct, $data);
    }

    public function saveDraft(Request $request, DigitalProduct $digitalProduct)
    {
        $this->assertOwner($digitalProduct, $request);
        $data = $this->validatedDraft($request, $digitalProduct);
        return $this->updateProduct($request, $digitalProduct, $data);
    }

    private function updateProduct(Request $request, DigitalProduct $product, array $data): DigitalProductResource
    {
        $creator = $request->user();

        return new DigitalProductResource($this->mutations->update(
            $product,
            $data,
            app(Entitlements::class)->limit($creator, 'max_upload_bytes'),
            $creator,
            $data['ai_copy_source_fingerprint'] ?? null,
        ));
    }

    public function submit(Request $request, DigitalProduct $digitalProduct)
    {
        $this->assertOwner($digitalProduct, $request);
        app(\App\TelegramAccess\TelegramOfferService::class)->verifySubmission($digitalProduct);
        $product = DB::transaction(function () use ($request, $digitalProduct): DigitalProduct {
            $quota = app(ProductQuota::class);
            [$creator, $product] = $this->lockOwnedProduct($quota, $request, $digitalProduct);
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
            $targetStatus = $requiresReview ? 'pending_approval' : 'approved';
            $quota->assertTransitionAllowed(
                $creator,
                $product,
                $targetStatus,
                targetCoursePublished: $product->isCourse() ? true : null,
            );

            $attributes = [
                'status' => $targetStatus,
                'rejection_reason' => null,
            ];
            if (!$requiresReview) {
                $attributes['approved_at'] = now();
            }
            $product->update($attributes);
            app(\App\Analytics\CreatorPublicationConversions::class)->authorizeSubmission($product);
            app(\App\Analytics\CreatorPublicationConversions::class)->recordListing($product);

            app(ProductReviewHistory::class)->recordSubmission($product, $from, $wasApproved, $request->user());

            return $product->fresh();
        }, 3);

        return new DigitalProductResource($product->isCourse() ? $product->load(['course', 'cover']) : $product);
    }

    private function prepareSubmission(DigitalProduct $product, ProductSettings $policy, bool $wasApproved): bool
    {
        if ($product->isTelegramAccess()) {
            app(\App\TelegramAccess\TelegramOfferService::class)->assertReady($product);

            return true;
        }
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

        DB::transaction(function () use ($digitalProduct, $request): void {
            $quota = app(ProductQuota::class);
            [$creator, $digitalProduct] = $this->lockOwnedProduct($quota, $request, $digitalProduct);
            abort_if($digitalProduct->status === 'archived', 422, __('This product is already archived.'));
            $quota->assertTransitionAllowed($creator, $digitalProduct, 'archived');
            $from = $digitalProduct->status;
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
        DB::transaction(function () use ($digitalProduct, $request): void {
            $quota = app(ProductQuota::class);
            [$creator, $digitalProduct] = $this->lockOwnedProduct($quota, $request, $digitalProduct);
            abort_unless($digitalProduct->status === 'archived', 422, __('Only archived products can be restored to draft.'));
            $quota->assertMutationAllowed($creator, $digitalProduct->workspace_id, [], $digitalProduct);
            $quota->assertTransitionAllowed($creator, $digitalProduct, 'draft');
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
        DB::transaction(function () use ($request, $digitalProduct): void {
            [, $digitalProduct] = $this->lockOwnedProduct(app(ProductQuota::class), $request, $digitalProduct);
            abort_if(
                $digitalProduct->orders()->whereIn('status', ['paid', 'fulfilled'])->exists(),
                409,
                __('Products with paid orders cannot be deleted. Archive them instead so buyers keep their downloads.'),
            );

            app(DigitalProductVisibility::class)->sync($digitalProduct, []);
            $digitalProduct->delete();
        });

        return response()->noContent();
    }

    /** @return array{0: \App\Models\User, 1: DigitalProduct} */
    private function lockOwnedProduct(ProductQuota $quota, Request $request, DigitalProduct $product): array
    {
        $creator = $quota->lockCreator($request->user()->id);
        $product = DigitalProduct::query()->lockForUpdate()->findOrFail($product->id);
        $this->assertOwner($product, $request);

        return [$creator, $product];
    }

    private function validated(Request $request, ?DigitalProduct $existing = null): array
    {
        $type = $request->input('type', $existing?->type ?? 'digital');
        if ($type === \App\TelegramAccess\TelegramAccessGrantService::PRODUCT_TYPE || $existing?->isTelegramAccess()) {
            return app(\App\TelegramAccess\TelegramOfferInput::class)->validate($request, $existing);
        }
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
            $rules['learning_outcomes'] = 'nullable|array|max:8';
            $rules['learning_outcomes.*'] = 'string|max:280';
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
        if ($existing->isTelegramAccess()) {
            return app(\App\TelegramAccess\TelegramOfferInput::class)->validate($request, $existing, draft: true);
        }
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
        // Omitted keys are already absent from validated data. Preserve explicit
        // nulls for nullable content that the creator can clear; keep the
        // non-null title/price/type and existing optional relation semantics.
        return array_filter($data, static fn ($v) => $v !== null)
            + \Illuminate\Support\Arr::only($data, ['description', 'cover_file_entry_id', 'seo_title', 'seo_description']);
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
