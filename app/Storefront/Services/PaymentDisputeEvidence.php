<?php

namespace App\Storefront\Services;

use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Models\StorefrontPaymentAttempt;
use App\Storefront\Models\StorefrontPaymentDispute;

final class PaymentDisputeEvidence
{
    /** @return array<string, mixed>|null */
    public function forOrder(StorefrontOrder $order): ?array
    {
        /** @var StorefrontPaymentAttempt|null $attempt */
        $attempt = $order->latestPaymentAttempt;
        if (! $attempt) {
            return null;
        }

        return [
            'status' => $attempt->status,
            'gateway' => $order->payment_gateway ?? 'chapa',
            'merchant_reference' => $attempt->merchant_reference,
            'chapa_reference' => $attempt->chapa_reference,
            'amount_cents' => $attempt->amount_cents,
            'currency' => $attempt->currency,
            'verified_at' => $attempt->verified_at?->toIso8601String(),
            'created_at' => $attempt->created_at?->toIso8601String(),
            'updated_at' => $attempt->updated_at?->toIso8601String(),
        ];
    }

    /** @return list<array<string, mixed>> */
    public function audit(StorefrontPaymentDispute $dispute): array
    {
        $dispute->loadMissing(['conversation.items', 'events']);

        $lifecycleEvents = ($dispute->events ?? collect())
            ->sortBy('id')
            ->values()
            ->map(fn ($event) => [
                'type' => 'dispute.lifecycle',
                'author' => $event->actor_role,
                'body' => [
                    'from' => $event->from_status,
                    'to' => $event->to_status,
                    'note' => $event->note,
                ],
                'created_at' => $event->created_at?->toIso8601String(),
            ]);

        $items = $dispute->conversation?->items ?? collect();
        $ticketEvents = $items
            ->sortBy('created_at')
            ->values()
            ->map(fn ($item) => [
                'type' => $item->type,
                'author' => $item->author ?? null,
                'body' => $item->type === 'event' ? ($item->body ?? null) : null,
                'created_at' => $item->created_at?->toIso8601String(),
            ]);

        return $lifecycleEvents->concat($ticketEvents)->values()->all();
    }
}
