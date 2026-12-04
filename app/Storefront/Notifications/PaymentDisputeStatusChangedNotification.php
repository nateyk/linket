<?php

namespace App\Storefront\Notifications;

use App\Mail\ReactEmailMailable;
use App\Mail\ReactEmailMessage;
use App\Storefront\Models\StorefrontPaymentDispute;
use App\Storefront\Models\StorefrontPaymentDisputeEvent;
use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use App\Storefront\Services\CreatePaymentDispute;
use App\Telegram\Support\TelegramNotificationChannels;
use App\Telegram\Support\TelegramNotificationPreferences;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\Telegram\TelegramMessage;

class PaymentDisputeStatusChangedNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [60, 300, 900];

    public function __construct(
        public int $disputeId,
        public string $fromStatus,
        public string $toStatus,
        public string $audience,
        public ?string $note = null,
    ) {
        $this->onQueue('default');
        $this->afterCommit();
    }

    public function via(object $notifiable): array
    {
        $channels = $this->audience === 'buyer' ? ['mail', 'database'] : ['mail'];

        return $this->audience === 'creator'
            ? TelegramNotificationChannels::append(
                $notifiable,
                $channels,
                TelegramNotificationPreferences::PAYMENT_DISPUTES,
            )
            : $channels;
    }

    public function viaQueues(): array
    {
        return [
            'mail' => 'mail',
            'database' => 'default',
            'telegram' => 'default',
        ];
    }

    public function shouldSend(object $notifiable, string $channel): bool
    {
        if ($channel === 'telegram' && ! TelegramNotificationChannels::isAvailableFor(
            $notifiable,
            TelegramNotificationPreferences::PAYMENT_DISPUTES,
        )) {
            return false;
        }

        $dispute = $this->dispute();
        return $dispute !== null && $this->canReceive($dispute, $notifiable);
    }

    public static function recordCreatorEvent(StorefrontPaymentDispute $dispute, StorefrontPaymentDisputeEvent $event): void
    {
        if ($dispute->creator_id) {
            app(NotificationOutbox::class)->record(NotificationEventType::CreatorDisputeChanged, $event->id, $dispute->creator_id);
        }
    }

    public static function forCreatorEvent(int $eventId, User $creator): ?self
    {
        $event = StorefrontPaymentDisputeEvent::with('dispute.order')->find($eventId);
        if (!$event?->dispute) {
            return null;
        }

        $notification = new self($event->storefront_payment_dispute_id, $event->from_status ?? '', $event->to_status, 'creator');

        return $notification->canReceive($event->dispute, $creator) ? $notification : null;
    }

    private function canReceive(StorefrontPaymentDispute $dispute, object $recipient): bool
    {
        $id = (int) $recipient->getKey();

        return match ($this->audience) {
            'creator' => $dispute->creator_id === $id && (int) $dispute->order?->creator_id === $id,
            'buyer' => $this->isCurrentBuyer($dispute, $recipient),
            'admin' => $recipient->fresh()?->can('admin.access') ?? false,
            default => false,
        };
    }

    private function isCurrentBuyer(StorefrontPaymentDispute $dispute, User $recipient): bool
    {
        $email = strtolower(trim((string) $dispute->order?->buyer_email));
        if ($email === '' || !hash_equals($dispute->buyer_email_hash, hash('sha256', $email))) {
            return false;
        }
        if ((int) $dispute->conversation?->user_id !== $recipient->id) {
            return false;
        }

        return strtolower((string) $recipient->email) === $email
            || $recipient->secondaryEmails()->where('address', $email)->exists();
    }

    public function toMail(object $notifiable): ReactEmailMailable
    {
        $dispute = $this->dispute();
        $label = $dispute
            ? (CreatePaymentDispute::REASON_LABELS[$dispute->reason] ?? $dispute->reason)
            : __('Payment dispute');

        $lines = [$this->summary($label)];
        if ($this->audience === 'admin' && $this->note) {
            $lines[] = __('Note: :note', ['note' => $this->note]);
        }

        return ReactEmailMessage::toNotifiable(
            $notifiable,
            subject: $this->subject($label),
            preview: $this->summary($label),
            heading: __('Hello, :name', ['name' => $notifiable->name ?? __('there')]),
            lines: $lines,
            actionLabel: __('Open Linket'),
            actionUrl: url($this->actionPath($dispute)),
        );
    }

    public function toTelegram(object $notifiable): TelegramMessage
    {
        $dispute = $this->dispute();
        $label = $dispute
            ? (CreatePaymentDispute::REASON_LABELS[$dispute->reason] ?? $dispute->reason)
            : __('Payment dispute');

        return TelegramMessage::create()
            ->normal()
            ->content($this->subject($label))
            ->line($this->summary($label))
            ->button(__('Open Linket'), url($this->actionPath($dispute)));
    }

    public function toDatabase(object $notifiable): array
    {
        $dispute = $this->dispute();
        $label = $dispute
            ? (CreatePaymentDispute::REASON_LABELS[$dispute->reason] ?? $dispute->reason)
            : __('Payment dispute');

        $lines = [
            ['content' => e($this->summary($label)), 'type' => 'primary'],
        ];

        return [
            'mainAction' => [
                'label' => __('Open Linket'),
                'action' => url($this->actionPath($dispute)),
            ],
            'lines' => $lines,
        ];
    }

    protected function dispute(): ?StorefrontPaymentDispute
    {
        return StorefrontPaymentDispute::query()
            ->with('order')
            ->find($this->disputeId);
    }

    private function subject(string $label): string
    {
        return match ($this->toStatus) {
            StorefrontPaymentDispute::STATUS_OPEN => __('New payment dispute: :label', ['label' => $label]),
            StorefrontPaymentDispute::STATUS_INVESTIGATING => __('Dispute under investigation: :label', ['label' => $label]),
            StorefrontPaymentDispute::STATUS_RESOLVED => __('Dispute resolved: :label', ['label' => $label]),
            StorefrontPaymentDispute::STATUS_CLOSED => __('Dispute closed: :label', ['label' => $label]),
            default => __('Payment dispute update: :label', ['label' => $label]),
        };
    }

    private function summary(string $label): string
    {
        return match ($this->toStatus) {
            StorefrontPaymentDispute::STATUS_OPEN => __('A payment dispute was opened for :label.', ['label' => $label]),
            StorefrontPaymentDispute::STATUS_INVESTIGATING => __('The dispute for :label is now being investigated.', ['label' => $label]),
            StorefrontPaymentDispute::STATUS_RESOLVED => __('The dispute for :label was marked resolved.', ['label' => $label]),
            StorefrontPaymentDispute::STATUS_CLOSED => __('The dispute for :label was closed.', ['label' => $label]),
            default => __('The dispute for :label was updated.', ['label' => $label]),
        };
    }

    private function actionPath(?StorefrontPaymentDispute $dispute): string
    {
        return match ($this->audience) {
            'creator' => $dispute?->order
                ? '/dashboard/orders?search='.rawurlencode($dispute->order->uuid)
                : '/dashboard/orders',
            'admin' => $dispute
                ? '/admin/financial/payment-activity?dispute='.rawurlencode($dispute->uuid)
                : '/admin/financial/payment-activity',
            default => '/myportal/orders',
        };
    }
}
