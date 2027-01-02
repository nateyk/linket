<?php

namespace App\Storefront\Controllers;

use App\Models\User;
use App\Storefront\Actions\SanitizeProductDescription;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\DigitalProductReviewEvent;
use App\Storefront\Notifications\ProductModerationNotification;
use App\Storefront\Notifications\ProductModerationSummaryNotification;
use App\Storefront\ProductQuota;
use App\Storefront\ProductReviewHistory;
use App\Storefront\Resources\AdminDigitalProductResource;
use Common\Files\FileEntry;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use League\Flysystem\FilesystemException;

class AdminDigitalProductsController extends Controller
{
    public function index(Request $request)
    {
        Gate::authorize('admin.access');

        $query = $this->reviewQueueQuery($request);
        $products = $query->paginate((int) $request->input('perPage', 15));
        $products->appends($request->only(['search', 'status', 'scope', 'perPage', 'sort']));

        $paginated = $products->toArray();
        $sanitizer = app(SanitizeProductDescription::class);
        $paginated['data'] = array_map(
            fn (array $row): array => $this->prepareIndexRow($row, $sanitizer),
            $paginated['data'],
        );
        // Keep the legacy top-level paginator fields while supplying the
        // shared admin table's filtered total and page metadata. Without
        // meta.total, the client treated the current page length as all rows.
        $paginated['meta'] = array_merge($paginated['meta'] ?? [], [
            'total' => $products->total(),
            'per_page' => $products->perPage(),
            'current_page' => $products->currentPage(),
            'last_page' => $products->lastPage(),
            'counters' => $this->reviewQueueCounters(),
        ]);

        return response()->json($paginated);
    }

    private function reviewQueueQuery(Request $request): Builder
    {
        $search = $request->string('search');
        $status = $request->string('status');
        $sort = $request->string('sort');
        $scope = $request->string('scope')->toString();

        $query = DigitalProduct::query()
            ->with(['creator', 'cover', 'files', 'biolinks'])
            ->withCount([
                'reviews',
                'reviews as hidden_reviews_count' => fn ($q) => $q->where('approved', false),
            ]);

        $query->when($search->isNotEmpty(), function ($q) use ($search) {
            $q->where(function ($q) use ($search) {
                $q->where('title', 'like', "%{$search}%")
                    ->orWhereHas('creator', function ($uq) use ($search) {
                        $uq->where('name', 'like', "%{$search}%")
                            ->orWhere('username', 'like', "%{$search}%")
                            ->orWhere('email', 'like', "%{$search}%");
                    });
            });
        });

        $query->when($status->isNotEmpty() && $status->toString() !== 'published', fn ($q) => $q->where('status', $status));

        $query->when($status->toString() === 'published' || $scope === 'published', fn ($q) => $q
            ->where('status', 'approved')
            ->whereNull('review_requested_at'));

        $query->when($scope === 'updated', fn ($q) => $q
            ->where('status', 'approved')
            ->whereNotNull('review_requested_at'));

        $this->sortReviewQueue($query, $sort->toString());

        return $query;
    }

    private function sortReviewQueue(Builder $query, string $sort): void
    {
        // Handle sorting: sort=id:desc or price_cents:asc, etc.
        $allowedSorts = ['id', 'title', 'price_cents', 'created_at', 'status'];
        if ($sort !== '') {
            [$field, $direction] = array_pad(explode(':', $sort, 2), 2, 'desc');
            $field = in_array($field, $allowedSorts, true) ? $field : 'created_at';
            $direction = strtolower($direction) === 'asc' ? 'asc' : 'desc';
            $query->orderBy($field, $direction);
        } else {
            $query->latest();
        }
    }

    private function reviewQueueCounters(): array
    {
        return [
            'total' => ['total' => DigitalProduct::count()],
            'pending_approval' => ['total' => DigitalProduct::where('status', 'pending_approval')->count()],
            'approved' => ['total' => DigitalProduct::where('status', 'approved')->count()],
            'published' => ['total' => DigitalProduct::where('status', 'approved')->whereNull('review_requested_at')->count()],
            'rejected' => ['total' => DigitalProduct::where('status', 'rejected')->count()],
            'draft' => ['total' => DigitalProduct::where('status', 'draft')->count()],
            'archived' => ['total' => DigitalProduct::where('status', 'archived')->count()],
            'updated' => ['total' => DigitalProduct::where('status', 'approved')->whereNotNull('review_requested_at')->count()],
        ];
    }

    private function prepareIndexRow(array $row, SanitizeProductDescription $sanitizer): array
    {
        // Render-only sanitization for the HTML injected by the admin list.
        if (array_key_exists('description', $row) && $row['description'] !== null) {
            $row['description'] = $sanitizer->execute($row['description']);
        }
        // Same semantics as DigitalProduct::hasPendingUpdate(): the list
        // badges and actions depend on this computed flag, and raw rows
        // do not carry model accessors.
        $row['has_pending_update'] = ($row['status'] ?? null) === 'approved'
            && !empty($row['review_requested_at']);
        $row['update_reverts_on_rejection'] = $row['has_pending_update']
            && is_array($row['pending_review_snapshot'] ?? null);
        if (isset($row['files']) && is_array($row['files'])) {
            $row['files'] = array_map(static function (array $file): array {
                unset($file['url'], $file['hash']);

                return $file;
            }, $row['files']);
        }

        return $row;
    }

    public function show(DigitalProduct $digitalProduct)
    {
        Gate::authorize('admin.access');

        $digitalProduct->load([
            'creator',
            'cover',
            'files',
            'biolinks',
            'course' => fn ($q) => $q->withCount([
                'chapters',
                'lessons',
                'lessons as published_lessons_count' => fn ($q) => $q->where('status', 'published'),
            ]),
            'reviewEvents' => fn ($q) => $q
                ->with('actor')
                ->orderByDesc('created_at')
                ->orderByDesc('id')
                ->limit(50),
        ])->loadCount([
            'orders as sales_count' => fn ($q) => $q->where('status', 'paid'),
            'reviews',
        ]);

        return new AdminDigitalProductResource($digitalProduct);
    }

    public function downloadFile(Request $request, DigitalProduct $digitalProduct, FileEntry $fileEntry)
    {
        Gate::authorize('admin.access');
        $attached = $digitalProduct->files()->whereKey($fileEntry->id)->exists()
            || (int) $digitalProduct->cover_file_entry_id === (int) $fileEntry->id;
        abort_unless($attached, 404, __('This file is not attached to the item.'));

        try {
            $disk = $fileEntry->getDisk();
            $path = $fileEntry->getStoragePath();
            abort_unless($disk->exists($path), 404, __('The uploaded file is no longer available.'));
            $stream = $disk->readStream($path);
        } catch (FilesystemException $exception) {
            report($exception);
            abort(503, __('The file could not be opened. Please try again later.'));
        }
        abort_unless(is_resource($stream), 503, __('The file could not be opened. Please try again later.'));

        // The API request checks access and opens the file before the browser
        // starts a normal session-authenticated, streamed attachment request.
        if ($request->boolean('prepare')) {
            fclose($stream);

            return response()->json([
                'url' => route('admin.items.files.download', [$digitalProduct, $fileEntry], false),
            ])->header('Cache-Control', 'private, no-store');
        }

        $filename = str_replace(['%', '/', '\\', "\r", "\n"], '', $fileEntry->getNameWithExtension());
        $filename = $filename !== '' ? $filename : 'download';

        return response()->streamDownload(function () use ($stream) {
            try {
                fpassthru($stream);
            } finally {
                fclose($stream);
            }
        }, $filename, [
            'Content-Type' => 'application/octet-stream',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function approve(Request $request, DigitalProduct $digitalProduct)
    {
        Gate::authorize('admin.access');

        abort_if(
            $this->applyDecision($digitalProduct->getKey(), true, null, $request->user()) === null,
            422,
        );

        return $digitalProduct->fresh()->load(['creator', 'cover', 'files', 'biolinks']);
    }

    public function reject(Request $request, DigitalProduct $digitalProduct)
    {
        Gate::authorize('admin.access');

        $data = $request->validate(['reason' => 'required|string|min:3|max:2000']);

        abort_if(
            $this->applyDecision($digitalProduct->getKey(), false, $data['reason'] ?? null, $request->user()) === null,
            422,
        );

        return $digitalProduct->fresh()->load(['creator', 'cover', 'files', 'biolinks']);
    }

    public function reReview(Request $request, DigitalProduct $digitalProduct)
    {
        Gate::authorize('admin.access');

        $data = $request->validate(['reason' => 'required|string|min:3|max:2000']);

        abort_if(
            $this->applyReReview($digitalProduct->getKey(), $data['reason'], $request->user()) === null,
            422,
        );

        return $digitalProduct->fresh()->load(['creator', 'cover', 'files', 'biolinks']);
    }

    public function bulkApprove(Request $request)
    {
        Gate::authorize('admin.access');

        $data = $request->validate([
            'ids' => 'required|array|min:1|max:100',
            'ids.*' => 'integer',
        ]);

        return response()->json(
            $this->applyBulk($data['ids'], true, null, $request->user()),
        );
    }

    public function bulkReject(Request $request)
    {
        Gate::authorize('admin.access');

        $data = $request->validate([
            'ids' => 'required|array|min:1|max:100',
            'ids.*' => 'integer',
            'reason' => 'required|string|min:3|max:2000',
        ]);

        return response()->json(
            $this->applyBulk($data['ids'], false, $data['reason'] ?? null, $request->user()),
        );
    }

    /**
     * @return array{approved?: int, rejected?: int, skipped: int}
     */
    private function applyBulk(array $ids, bool $approve, ?string $reason, User $actor): array
    {
        $ids = array_values(array_unique(array_map('intval', $ids)));
        sort($ids);
        [$processed, $byCreator] = DB::transaction(
            fn () => $this->recordBulkDecisions($ids, $approve, $reason, $actor),
            3,
        );

        foreach ($byCreator as $entry) {
            $this->notifyBulkCreator($entry['creator'], $entry['reviews']);
        }

        return [
            $approve ? 'approved' : 'rejected' => $processed,
            'skipped' => count($ids) - $processed,
        ];
    }

    private function recordBulkDecisions(array $ids, bool $approve, ?string $reason, User $actor): array
    {
        $processed = 0;
        $byCreator = [];
        $creatorIds = DigitalProduct::query()
            ->whereIn('id', $ids)
            ->orderBy('user_id')
            ->distinct()
            ->pluck('user_id');
        $quota = app(ProductQuota::class);
        foreach ($creatorIds as $creatorId) {
            $quota->lockCreator((int) $creatorId);
        }

        foreach ($ids as $id) {
            $result = $this->decide($id, $approve, $reason, $actor);
            if ($result === null) {
                continue;
            }

            $processed++;
            $creator = $result['product']->creator;
            if (!$creator) {
                continue;
            }

            $byCreator[$creator->id] ??= ['creator' => $creator, 'reviews' => collect()];
            $byCreator[$creator->id]['reviews']->push($result['review']);
        }

        $this->queueBulkInbox($byCreator);

        return [$processed, $byCreator];
    }

    private function queueBulkInbox(array $byCreator): void
    {
        $history = app(ProductReviewHistory::class);

        foreach ($byCreator as $entry) {
            $reviews = $entry['reviews'];
            if ($reviews->count() === 1) {
                $history->queueCreatorInbox($reviews->first());
                continue;
            }

            $history->queueBatchInbox($entry['creator']->id, $reviews->pluck('id')->all());
        }
    }

    private function notifyBulkCreator(User $creator, \Illuminate\Support\Collection $reviews): void
    {
        try {
            $notification = $reviews->count() === 1
                ? ProductModerationNotification::fromReview($reviews->first())
                : ProductModerationSummaryNotification::fromReviews($reviews);
            $creator->notify($notification);
        } catch (\Throwable $exception) {
            \Illuminate\Support\Facades\Log::error('Failed to queue bulk product moderation notification', [
                'creator_id' => $creator->id,
                'count' => $reviews->count(),
                'exception_type' => $exception::class,
            ]);
        }
    }

    /**
     * Apply one moderation decision under a row lock. Returns null when the
     * product is missing or not actionable, so bulk calls can skip it.
     */
    private function applyDecision(int $id, bool $approve, ?string $reason, User $actor): ?DigitalProduct
    {
        $result = $this->decide($id, $approve, $reason, $actor, notifyCreator: true);

        if ($result === null) {
            return null;
        }

        $this->sendReviewNotification($result['product'], $result['review']);

        return $result['product'];
    }

    private function applyReReview(int $id, string $reason, User $actor): ?DigitalProduct
    {
        $result = DB::transaction(function () use ($id, $reason, $actor): ?array {
            $creatorId = DigitalProduct::query()->whereKey($id)->value('user_id');
            if ($creatorId === null) {
                return null;
            }

            $quota = app(ProductQuota::class);
            $creator = $quota->lockCreator((int) $creatorId);
            $product = DigitalProduct::query()
                ->with('creator')
                ->whereKey($id)
                ->lockForUpdate()
                ->first();

            if (!$product || $product->status !== 'approved' || $product->review_requested_at !== null) {
                return null;
            }

            $quota->assertTransitionAllowed($creator, $product, 'pending_approval');
            $product->update([
                'status' => 'pending_approval',
                'rejection_reason' => $reason,
                'review_requested_at' => null,
                'review_requested_by' => null,
                'pending_review_snapshot' => null,
            ]);

            $history = app(ProductReviewHistory::class);
            $review = $history->record(
                $product,
                're_review',
                'approved',
                'pending_approval',
                $actor,
                'admin',
                $reason,
            );
            $history->queueCreatorInbox($review);

            return ['product' => $product, 'review' => $review];
        });

        if ($result === null) {
            return null;
        }

        $this->sendReviewNotification($result['product'], $result['review']);

        return $result['product'];
    }

    private function sendReviewNotification(DigitalProduct $product, DigitalProductReviewEvent $review): void
    {
        try {
            $product->creator?->notify(ProductModerationNotification::fromReview($review));
        } catch (\Throwable $exception) {
            \Illuminate\Support\Facades\Log::error('Failed to queue product moderation notification', [
                'product_id' => $product->id,
                'review_event_id' => $review->id,
                'exception_type' => $exception::class,
            ]);
        }
    }

    /**
     * @return array{product: DigitalProduct, review: DigitalProductReviewEvent}|null
     */
    private function decide(
        int $id,
        bool $approve,
        ?string $reason,
        User $actor,
        bool $notifyCreator = false,
    ): ?array {
        return DB::transaction(function () use ($id, $approve, $reason, $actor, $notifyCreator): ?array {
            $creatorId = DigitalProduct::query()->whereKey($id)->value('user_id');
            if ($creatorId === null) {
                return null;
            }

            $quota = app(ProductQuota::class);
            $creator = $quota->lockCreator((int) $creatorId);
            $product = DigitalProduct::query()
                ->with('creator')
                ->whereKey($id)
                ->lockForUpdate()
                ->first();

            if (!$product || (int) $product->user_id !== (int) $creator->id) {
                return null;
            }

            $isUpdate = $product->status === 'approved' && $product->review_requested_at !== null;
            if ($product->status !== 'pending_approval' && !$isUpdate) {
                return null;
            }

            $this->assertDecisionQuota($quota, $creator, $product, $approve, $isUpdate);

            $storageUsageBefore = app(\App\Entitlements\CreatorPrivateStorage::class)
                ->usageBytes($creator);
            $review = $this->recordDecision(
                $product,
                $isUpdate,
                $approve,
                $reason,
                $actor,
                $creator,
                $storageUsageBefore,
            );
            app(ProductReviewHistory::class)->resolveAdminReview($product);
            if ($notifyCreator) {
                app(ProductReviewHistory::class)->queueCreatorInbox($review);
            }

            return ['product' => $product, 'review' => $review];
        });
    }

    private function assertDecisionQuota(
        ProductQuota $quota,
        User $creator,
        DigitalProduct $product,
        bool $approve,
        bool $isUpdate,
    ): void {
        app(\App\TelegramAccess\TelegramOfferService::class)->assertModerationReady($product, $approve);
        $snapshot = $product->pending_review_snapshot;
        $restoringSnapshot = !$approve && $isUpdate && is_array($snapshot);
        $targetStatus = $approve || $restoringSnapshot ? 'approved' : 'rejected';
        $targetType = $restoringSnapshot
            ? ($snapshot['type'] ?? $product->type ?? 'digital')
            : ($product->type ?? 'digital');
        $targetPriceCents = $restoringSnapshot
            ? (int) ($snapshot['price_cents'] ?? $product->price_cents)
            : (int) $product->price_cents;
        $quota->assertTransitionAllowed(
            $creator,
            $product,
            $targetStatus,
            $targetType,
            $targetPriceCents,
            $targetType === 'course'
                ? $product->course()->whereNotNull('published_at')->exists()
                : null,
        );

    }

    private function recordDecision(
        DigitalProduct $product,
        bool $isUpdate,
        bool $approve,
        ?string $reason,
        User $actor,
        User $creator,
        int $storageUsageBefore,
    ): DigitalProductReviewEvent {
        $from = $product->status;
        $snapshot = $product->pending_review_snapshot;
        $meta = [];

        if ($approve) {
            $event = $isUpdate ? 'update_approved' : 'approved';
            $product->update([
                'status' => 'approved',
                'approved_at' => now(),
                'rejection_reason' => null,
                'review_requested_at' => null,
                'review_requested_by' => null,
                'pending_review_snapshot' => null,
            ]);
            app(\App\Analytics\CreatorPublicationConversions::class)->recordListing($product);
        } elseif ($isUpdate && is_array($snapshot)) {
            $event = 'update_reverted';
            app(\App\Storefront\ApprovedContentSnapshot::class)->restore($product, $snapshot);
            app(\App\Entitlements\CreatorPrivateStorage::class)
                ->assertAttachmentWithinLimit($creator, $storageUsageBefore);
            $meta['restored'] = array_keys($snapshot);
        } else {
            $event = $isUpdate ? 'update_rejected' : 'rejected';
            $product->update([
                'status' => 'rejected',
                'rejection_reason' => $reason,
                'review_requested_at' => null,
                'review_requested_by' => null,
                'pending_review_snapshot' => null,
            ]);
        }

        return app(ProductReviewHistory::class)->record(
            $product,
            $event,
            $from,
            $product->status,
            $actor,
            'admin',
            $reason,
            $meta,
        );
    }
}
