<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Storefront\Models\StorefrontPayoutIntent;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;

final class AdminPayoutMonitoring
{
    private const REVIEW_AFTER_FAILURES = 3;
    private const REVIEW_AFTER_MINUTES = 60;

    public static function applyAttentionFilter(Builder $query): void
    {
        $query->where(function (Builder $attention): void {
            $attention->where('status', StorefrontPayoutIntent::STATUS_REQUIRES_ACTION)
                ->orWhere(function (Builder $pending): void {
                    $pending->whereIn('status', [StorefrontPayoutIntent::STATUS_SUBMITTED, StorefrontPayoutIntent::STATUS_PROVIDER_PENDING])
                        ->where(fn (Builder $stale) => $stale->where('verification_failures', '>=', self::REVIEW_AFTER_FAILURES)
                            ->orWhere('created_at', '<=', now()->subMinutes(self::REVIEW_AFTER_MINUTES)));
                });
        });
    }

    public function detail(StorefrontPayoutIntent $intent): array
    {
        $events = DB::table('storefront_payout_verification_events')
            ->where('payout_intent_id', $intent->id)
            ->orderByDesc('id')
            ->limit(20)
            ->get(['id', 'source', 'outcome', 'intent_status', 'error_code', 'http_status',
                'approved_amount_cents', 'provider_amount_cents', 'provider_charge_cents', 'currency', 'created_at'])
            ->map(function ($event) {
                $event->created_at = Carbon::parse($event->created_at, config('app.timezone'))->toISOString();
                return $event;
            });

        return [
            'health' => $this->health($intent),
            'merchant_mode' => $intent->merchant_mode,
            'verification_failures' => (int) $intent->verification_failures,
            'next_verification_at' => $intent->isPending() ? $intent->next_verification_at : null,
            'events' => $events,
        ];
    }

    public function health(StorefrontPayoutIntent $intent): string
    {
        if ($intent->status === StorefrontPayoutIntent::STATUS_REQUIRES_ACTION) {
            return 'needs_review';
        }
        if (!$intent->isPending()) {
            return 'inactive';
        }
        if ((int) $intent->verification_failures >= self::REVIEW_AFTER_FAILURES) {
            return 'needs_review';
        }
        if ($intent->created_at?->lte(now()->subMinutes(self::REVIEW_AFTER_MINUTES))) {
            return 'needs_review';
        }

        return 'pending';
    }
}
