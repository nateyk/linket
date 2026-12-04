<?php

namespace App\Storefront\Notifications;

use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\DigitalProductReviewEvent;
use App\Telegram\Support\TelegramNotificationChannels;
use App\Telegram\Support\TelegramNotificationPreferences;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use App\Mail\ReactEmailMailable;
use App\Mail\ReactEmailMessage;
use Illuminate\Notifications\Notification;
use NotificationChannels\Telegram\TelegramMessage;

class ProductModerationNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [60, 300, 900];

    /** @var array{creator_id: int, title: string, type: string}|null */
    private ?array $reviewSnapshot = null;

    public function __construct(
        public int $productId,
        public string $event,
        public ?string $reason = null,
    ) {
        $this->onQueue('default');
        $this->afterCommit();
    }

    public static function fromReview(DigitalProductReviewEvent $review): self
    {
        $event = match ($review->event) {
            'submitted', 'update_submitted' => $review->to_status === 'approved' ? 'auto_published' : 'review_requested',
            'updated' => 'update_review_requested',
            default => $review->event,
        };
        $notification = new self($review->digital_product_id, $event, $review->reason);
        $notification->reviewSnapshot = $review->notification_snapshot;

        return $notification;
    }

    public function via(object $notifiable): array
    {
        return TelegramNotificationChannels::append(
            $notifiable,
            $this->reviewSnapshot === null ? ['mail', 'database'] : ['mail'],
            TelegramNotificationPreferences::PRODUCT_MODERATION,
        );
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
            TelegramNotificationPreferences::PRODUCT_MODERATION,
        )) {
            return false;
        }

        return DigitalProduct::query()
            ->whereKey($this->productId)
            ->where('user_id', $notifiable->id)
            ->exists();
    }

    public function toMail(object $notifiable): ReactEmailMailable
    {
        $product = $this->product();
        $heading = __('Hello, :name', ['name' => $notifiable->name]);

        if (!$product) {
            return ReactEmailMessage::toNotifiable(
                $notifiable,
                __('Product update'),
                __('Product update'),
                $heading,
                [__('Your product catalog changed. Open your dashboard for the latest.')],
                __('Open dashboard'),
                url('/dashboard/items'),
            );
        }

        $lines = [$this->summary($product)];
        if ($this->includesReason() && $this->reason) {
            $lines[] = __('Reason: :reason', ['reason' => $this->reason]);
        }

        return ReactEmailMessage::toNotifiable(
            $notifiable,
            $this->subject(),
            $this->subject(),
            $heading,
            $lines,
            $this->actionLabel(),
            url($this->actionPath($product)),
        );
    }

    public function toTelegram(object $notifiable): TelegramMessage
    {
        $product = $this->product();
        $message = TelegramMessage::create()->normal();

        if (! $product) {
            return $message
                ->content(__('Product update'))
                ->line(__('Your product catalog changed. Open Linket for the latest.'))
                ->button(__('Open dashboard'), url('/dashboard/items'));
        }

        $message
            ->content($this->subject())
            ->line($this->summary($product));

        if ($this->includesReason() && $this->reason) {
            $message->line(__('Reason: :reason', ['reason' => $this->reason]));
        }

        return $message->button(
            $this->actionLabel(),
            url($this->actionPath($product)),
        );
    }

    public function toDatabase(object $notifiable): array
    {
        $product = $this->product();

        if (!$product) {
            return [
                'mainAction' => ['label' => __('Open dashboard'), 'action' => url('/dashboard/items')],
                'lines' => [[
                    'content' => e(__('Your product catalog changed. Open your dashboard for the latest.')),
                    'type' => 'primary',
                ]],
            ];
        }

        $lines = [
            ['content' => e($this->summary($product)), 'type' => 'primary'],
        ];

        if ($this->includesReason() && $this->reason) {
            $lines[] = [
                'content' => e(__('Reason: :reason', ['reason' => $this->reason])),
                'type' => 'secondary',
            ];
        }

        return [
            'mainAction' => [
                'label' => $this->actionLabel(),
                'action' => url($this->actionPath($product)),
            ],
            'lines' => $lines,
        ];
    }

    private function product(): ?DigitalProduct
    {
        if ($this->reviewSnapshot !== null) {
            return (new DigitalProduct)->forceFill([
                'id' => $this->productId,
                'title' => $this->reviewSnapshot['title'],
                'type' => $this->reviewSnapshot['type'],
            ]);
        }

        return DigitalProduct::query()->find($this->productId);
    }

    private function isRejection(): bool
    {
        return in_array($this->event, ['rejected', 'update_rejected', 'update_reverted'], true);
    }

    private function includesReason(): bool
    {
        return $this->isRejection() || $this->event === 're_review';
    }

    private function subject(): string
    {
        return match ($this->event) {
            'approved' => __('Your product is live'),
            'update_approved' => __('Your product update is live'),
            'rejected' => __('Your product needs changes'),
            'update_rejected' => __('Your product update needs changes'),
            'update_reverted' => __('Your product update was rejected'),
            're_review' => __('Your product was sent back for review'),
            'review_requested' => __('Your submission is in review'),
            'update_review_requested' => __('Your update is in review'),
            'auto_published' => __('Your product was published automatically'),
            default => __('Product update'),
        };
    }

    private function summary(DigitalProduct $product): string
    {
        return match ($this->event) {
            'approved' => __('Your product ":title" is now live.', ['title' => $product->title]),
            'update_approved' => __('Your update to ":title" is now live.', ['title' => $product->title]),
            'rejected' => __('Your product ":title" needs changes.', ['title' => $product->title]),
            'update_rejected' => __('Your update to ":title" needs changes.', ['title' => $product->title]),
            'update_reverted' => __('Your update to ":title" was rejected. Your previous version is still live.', ['title' => $product->title]),
            're_review' => __('Your product ":title" was taken off the storefront for another review.', ['title' => $product->title]),
            'review_requested' => __('We received ":title" for review.', ['title' => $product->title]),
            'update_review_requested' => __('Your update to ":title" is in review. Your existing product remains live.', ['title' => $product->title]),
            'auto_published' => __('":title" was published automatically.', ['title' => $product->title]),
            default => __('Your product ":title" was updated.', ['title' => $product->title]),
        };
    }

    private function actionLabel(): string
    {
        return $this->isRejection()
            ? __('Fix and resubmit')
            : __('Open product');
    }

    private function actionPath(DigitalProduct $product): string
    {
        return $product->isCourse()
            ? "/dashboard/items/{$product->id}/course"
            : "/dashboard/items/{$product->id}/edit";
    }
}
