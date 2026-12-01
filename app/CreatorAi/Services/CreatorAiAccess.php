<?php

namespace App\CreatorAi\Services;

use App\Models\User;
use App\Payments\Models\PaymentTransaction;
use Common\Billing\Subscription;
use Common\Workspaces\Models\Workspace;
use Illuminate\Database\Eloquent\Builder;

/**
 * Shared server-side authorization boundary for native Linket AI and future
 * read-only remote MCP tools. Never authorize from user-supplied tier labels.
 */
final class CreatorAiAccess
{
    private const BASIC = [
        'sales_summary', 'sales_trends', 'product_performance', 'writing_basic',
    ];

    private const PRO = [
        'order_insights', 'mcp', 'forecast', 'writing_advanced', 'storefront_drafts',
    ];

    public function allows(User $creator, int $workspaceId, string $ability): bool
    {
        if (
            ! $creator->exists
            || $workspaceId < 1
            || ! in_array($ability, [...self::BASIC, ...self::PRO], true)
            || ! (bool) config('creator_ai.enabled', false)
            || ! (bool) config('creator_ai.features.'.$ability, false)
        ) {
            return false;
        }

        if (! Workspace::query()->forUser((int) $creator->id)->whereKey($workspaceId)->exists()) {
            return false;
        }

        return in_array($ability, self::BASIC, true)
            || $this->hasCurrentVerifiedPro($creator);
    }

    /**
     * Reuse the same current, Chapa-backed Pro proof for generation
     * accounting. A dashboard feature flag must not change the creator's
     * actual billing tier or the shared per-creator quota.
     */
    public function verifiedPro(User $creator): bool
    {
        return $creator->exists && $this->hasCurrentVerifiedPro($creator);
    }

    public function authorize(User $creator, int $workspaceId, string $ability): void
    {
        abort_unless($this->allows($creator, $workspaceId, $ability), 403);
    }

    private function hasCurrentVerifiedPro(User $creator): bool
    {
        $subscription = Subscription::query()
            ->where('user_id', $creator->id)
            ->where('gateway_name', 'chapa')
            ->where('gateway_status', 'active')
            ->whereHas('product', static fn (Builder $query): Builder => $query
                ->where('system_key', 'pro')
                ->where('free', false)
                ->where('is_default', false))
            ->where(static fn (Builder $query): Builder => $query
                ->where('renews_at', '>', now())
                ->orWhere('ends_at', '>', now()))
            ->where(static fn (Builder $query): Builder => $query
                ->whereNull('ends_at')
                ->orWhere('ends_at', '>', now()))
            ->latest('id')
            ->first(['id', 'product_id']);

        if (! $subscription) {
            return false;
        }

        // A subscription status string by itself is not payment evidence.
        // Require a settled Chapa subscription transaction linked to the subscription or user.
        return PaymentTransaction::query()
            ->where('gateway', 'chapa')
            ->where('purpose', 'subscription')
            ->where('status', 'paid')
            ->whereNotNull('verified_at')
            ->where(static fn (Builder $query): Builder => $query
                ->where(static fn (Builder $sub): Builder => $sub
                    ->where('payable_type', Subscription::class)
                    ->where('payable_id', $subscription->id))
                ->orWhere(static fn (Builder $sub): Builder => $sub
                    ->where('payable_type', User::class)
                    ->where('payable_id', $creator->id)))
            ->exists();
    }
}
