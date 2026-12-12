<?php

namespace App\Storefront;

use App\Entitlements\Entitlements;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use LogicException;

final class ProductQuota
{
    // Every slot-consuming mutation acquires the same creator row first.
    // The lock must remain held until the product write commits.
    public function lockCreator(int $creatorId): User
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Product quota locks require a transaction.');
        }

        return User::query()->lockForUpdate()->findOrFail($creatorId);
    }

    public function publishedDigitalProductsQuery(int $creatorId, int $workspaceId): Builder
    {
        return DigitalProduct::query()
            ->where('workspace_id', $workspaceId)
            ->where('user_id', $creatorId)
            ->where('status', 'approved')
            ->where(fn (Builder $query) => $query->where('type', '!=', 'course')->orWhereNull('type'));
    }

    public function publishedCoursesQuery(int $creatorId, int $workspaceId): Builder
    {
        return DigitalProduct::query()
            ->where('workspace_id', $workspaceId)
            ->where('user_id', $creatorId)
            ->where('type', 'course')
            ->where('status', 'approved')
            ->whereHas('course', fn (Builder $query) => $query->whereNotNull('published_at'));
    }

    public function draftProductsQuery(int $creatorId, int $workspaceId): Builder
    {
        return DigitalProduct::query()
            ->where('workspace_id', $workspaceId)
            ->where('user_id', $creatorId)
            ->where('status', 'draft');
    }

    public function assertMutationAllowed(
        User $creator,
        int $workspaceId,
        array $attributes,
        ?DigitalProduct $existing = null,
    ): void {
        $entitlements = app(Entitlements::class);
        $isCourse = ($attributes['type'] ?? $existing?->type ?? 'digital') === 'course';

        // A plan change must not make previously created courses uneditable.
        if ($isCourse && ($existing === null || !$existing->isCourse())) {
            abort_unless($entitlements->enabled($creator, 'course_creation_enabled'), 403, __('Course creation is not enabled for your plan.'));
        }

        if ($existing === null) {
            $this->assertDraftCapacity($creator->id, $workspaceId);

            return;
        }

        $targetType = $attributes['type'] ?? $existing->type ?? 'digital';
        $targetCoursePublished = $targetType === 'course'
            && $existing->isCourse()
            && $existing->course()->whereNotNull('published_at')->exists();

        $this->assertTransitionAllowed(
            $creator,
            $existing,
            $existing->status,
            $targetType,
            (int) ($attributes['price_cents'] ?? $existing->price_cents ?? 0),
            $targetCoursePublished,
        );
    }

    public function assertTransitionAllowed(
        User $creator,
        DigitalProduct $product,
        string $targetStatus,
        ?string $targetType = null,
        ?int $targetPriceCents = null,
        ?bool $targetCoursePublished = null,
    ): void {
        $targetType ??= $product->type ?? 'digital';
        $targetPriceCents ??= (int) $product->price_cents;
        $targetCoursePublished ??= $targetType === 'course'
            && $product->course()->whereNotNull('published_at')->exists();

        $wasPublished = $this->isPublished($product, $product->type ?? 'digital', $product->status);
        $willBePublished = $this->isPublished($product, $targetType, $targetStatus, $targetCoursePublished);
        $wasDigital = ($product->type ?? 'digital') !== 'course';
        $willBeDigital = $targetType !== 'course';

        if ($targetStatus === 'archived') {
            return;
        }

        if (!$willBePublished) {
            if ($targetStatus === 'draft' && $product->status !== 'draft') {
                $this->assertDraftCapacity($product->user_id, $product->workspace_id);
            }

            return;
        }

        if ($wasPublished && $wasDigital === $willBeDigital) {
            $this->assertPriceTierChangeAllowed($creator, $product, $wasDigital, $targetPriceCents);

            return;
        }

        $this->assertPublishedQuota($creator, $product->workspace_id, $targetType, $targetPriceCents, $product->id);
    }

    private function assertPriceTierChangeAllowed(
        User $creator,
        DigitalProduct $product,
        bool $isDigital,
        int $targetPriceCents,
    ): void {
        if (!$isDigital || ((int) $product->price_cents <= 0) === ($targetPriceCents <= 0)) {
            return;
        }

        $this->assertDigitalProductTierQuota($creator, $product->workspace_id, $targetPriceCents, $product->id);
    }

    private function isPublished(
        DigitalProduct $product,
        string $type,
        string $status,
        ?bool $coursePublished = null,
    ): bool {
        if ($status !== 'approved') {
            return false;
        }

        if ($type !== 'course') {
            return true;
        }

        return $coursePublished ?? $product->course()->whereNotNull('published_at')->exists();
    }

    private function assertDraftCapacity(int $creatorId, int $workspaceId): void
    {
        $limit = max(0, (int) config('store.max_draft_products', 5));

        $this->assertQuota(
            $this->draftProductsQuery($creatorId, $workspaceId),
            $limit,
            "You've reached the limit of :count drafts.",
            ['count' => $limit],
        );
    }

    private function assertPublishedQuota(
        User $creator,
        int $workspaceId,
        string $type,
        int $priceCents,
        int $excludeProductId,
    ): void {
        $entitlements = app(Entitlements::class);
        $planName = $entitlements->planFor($creator)?->name ?? 'plan';

        if ($type === 'course') {
            $query = $this->publishedCoursesQuery($creator->id, $workspaceId)
                ->whereKeyNot($excludeProductId);
            $this->assertQuota(
                $query,
                $entitlements->limit($creator, 'max_courses'),
                "You've reached your :plan limit of :count courses.",
                ['plan' => $planName],
            );

            return;
        }

        $query = $this->publishedDigitalProductsQuery($creator->id, $workspaceId)
            ->whereKeyNot($excludeProductId);
        $this->assertQuota(
            clone $query,
            $entitlements->limit($creator, 'max_products'),
            "You've reached your :plan limit of :count digital products.",
            ['plan' => $planName],
        );
        $this->assertDigitalProductTierQuota($creator, $workspaceId, $priceCents, $excludeProductId);
    }

    private function assertDigitalProductTierQuota(
        User $creator,
        int $workspaceId,
        int $priceCents,
        int $excludeProductId,
    ): void {
        $entitlements = app(Entitlements::class);
        $isFree = $priceCents <= 0;
        $query = $this->publishedDigitalProductsQuery($creator->id, $workspaceId)
            ->where('price_cents', $isFree ? '<=' : '>', 0)
            ->whereKeyNot($excludeProductId);
        $planName = $entitlements->planFor($creator)?->name ?? 'plan';

        $this->assertQuota(
            $query,
            $entitlements->limit($creator, $isFree ? 'max_free_products' : 'max_paid_products'),
            $isFree
                ? "You've reached your :plan limit of :count free products."
                : "You've reached your :plan limit of :count paid products.",
            ['plan' => $planName],
        );
    }

    private function assertQuota(Builder $query, ?int $limit, string $message, array $replace = []): void
    {
        if ($limit === null) {
            return;
        }

        abort_if(
            $limit === 0 || $query->limit($limit)->lockForUpdate()->pluck('id')->count() >= $limit,
            422,
            __($message, ['count' => $limit, ...$replace]),
        );
    }
}
