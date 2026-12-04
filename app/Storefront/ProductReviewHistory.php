<?php

namespace App\Storefront;

use App\Models\User;
use App\Notifications\AdminActionNotifications;
use App\Notifications\AdminInbox;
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

    public function queueCreatorInbox(
        DigitalProductReviewEvent $history,
        NotificationEventType $type = NotificationEventType::ProductModerationDecided,
    ): void
    {
        $creatorId = $history->notification_snapshot['creator_id'] ?? null;
        if ($creatorId !== null) {
            $this->outbox->record(
                $type,
                $history->id,
                $creatorId,
            );
        }
    }

    public function recordSubmission(DigitalProduct $product, string $from, bool $wasApproved, ?User $actor): void
    {
        $history = $this->record(
            $product,
            $wasApproved ? 'update_submitted' : 'submitted',
            $from,
            $product->status,
            $actor,
            'creator',
        );

        $this->queueCreatorInbox(
            $history,
            $product->status === 'approved'
                ? NotificationEventType::ProductAutoPublished
                : NotificationEventType::ProductReviewRequested,
        );
        if ($actor && $product->status === 'pending_approval') {
            app(AdminInbox::class)->record(NotificationEventType::AdminProductReviewRequested, $history->id);
        }
    }

    public function resolveAdminReview(DigitalProduct $product): void
    {
        $id = AdminActionNotifications::latestCreatorReview($product);
        if ($id !== null) {
            app(AdminInbox::class)->resolve(NotificationEventType::AdminProductReviewRequested, $id);
        }
    }

    public function recordUpdate(DigitalProduct $product, ?User $actor, array $changed, bool $firstRequest): void
    {
        $meta = ['changed' => $changed];
        if ($firstRequest) {
            $meta['review_requested'] = true;
        }

        $history = $this->record($product, 'updated', $product->status, $product->status, $actor, 'creator', meta: $meta);
        if ($firstRequest) {
            $this->queueCreatorInbox($history, NotificationEventType::ProductReviewRequested);
            if ($actor) {
                app(AdminInbox::class)->record(NotificationEventType::AdminProductReviewRequested, $history->id);
            }
        }
    }

    public function queueBatchInbox(int $creatorId, array $reviewIds): void
    {
        $this->outbox->record(
            NotificationEventType::ProductModerationBatchDecided,
            $reviewIds[0],
            $creatorId,
            $reviewIds,
        );
    }
}
