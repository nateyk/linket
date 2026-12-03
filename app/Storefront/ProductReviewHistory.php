<?php

namespace App\Storefront;

use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\DigitalProductReviewEvent;

final class ProductReviewHistory
{
    public function __construct(private readonly NotificationOutbox $outbox) {}

    public function record(
        DigitalProduct $product,
        string $event,
        ?string $from,
        ?string $to,
        ?User $actor,
        string $actorRole,
        ?string $reason = null,
        array $meta = [],
    ): DigitalProductReviewEvent {
        return $product->reviewEvents()->create([
            'actor_id' => $actor?->id,
            'actor_role' => $actor === null ? 'system' : $actorRole,
            'event' => $event,
            'from_status' => $from,
            'to_status' => $to,
            'reason' => $reason,
            'meta' => $meta === [] ? null : $meta,
            'notification_snapshot' => [
                'creator_id' => $product->user_id,
                'title' => $product->title,
                'type' => $product->type,
            ],
        ]);
    }

    public function queueCreatorInbox(DigitalProductReviewEvent $history): void
    {
        $creatorId = $history->notification_snapshot['creator_id'] ?? null;
        if ($creatorId !== null) {
            $this->outbox->record(
                NotificationEventType::ProductModerationDecided,
                $history->id,
                $creatorId,
            );
        }
    }
}
