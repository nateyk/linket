<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Storefront\Models\PayoutRequest;

final class PayoutLifecyclePresentation
{
    public function settlement(PayoutRequest $payout): ?array
    {
        if ($payout->status !== 'paid' || !$payout->relationLoaded('latestPayoutIntent')) {
            return null;
        }
        $intent = $payout->latestPayoutIntent;
        if ($intent?->amount_cents !== $payout->amount_cents || $intent->currency !== $payout->currency) {
            return null;
        }

        return PayoutSettlementAmounts::fromIntent($intent);
    }

    /** Project missing terminal activity from the committed lifecycle timestamp, without backfilling records. */
    public function activities(PayoutRequest $payout, bool $admin): array
    {
        $activities = $payout->activities->map(fn ($activity) => [
            'id' => $activity->id,
            'action' => $activity->action,
            'note' => $this->note($activity, $admin),
            'created_at' => $activity->created_at,
            'actor' => $activity->actor ? ['name' => $activity->actor->name] : null,
        ]);
        $terminal = $this->terminal($payout);
        if ($terminal && !$activities->contains('action', $terminal['action'])) {
            $activities->push($terminal);
        }

        return $activities->sortBy('created_at')->values()->all();
    }

    private function note($activity, bool $admin): ?string
    {
        // Submission notes are historical raw statuses and merchant references, not current settlement.
        if ($activity->action === 'chapa_transfer_submitted') {
            return null;
        }

        return $admin ? $activity->note : null;
    }

    private function terminal(PayoutRequest $payout): ?array
    {
        $timestamp = match ($payout->status) {
            'paid' => $payout->paid_at,
            'rejected' => $payout->rejected_at,
            'cancelled' => $payout->cancelled_at,
            default => null,
        };
        if (!$timestamp) {
            return null;
        }

        return [
            'id' => 'terminal-'.$payout->status,
            'action' => $payout->status,
            'note' => null,
            'created_at' => $timestamp,
            'actor' => null,
        ];
    }
}
