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
use Illuminate\Support\Collection;
use NotificationChannels\Telegram\TelegramMessage;

class ProductModerationSummaryNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [60, 300, 900];

    private array $groups = [];

    private ?array $productIds = null;

    /**
     * @param  array<int, string>  $titles
     */
    public function __construct(
        public string $event,
        public array $titles,
        public ?string $reason = null,
    ) {
        $this->onQueue('default');
        $this->afterCommit();
    }

    /** @param Collection<int, DigitalProductReviewEvent> $reviews */
    public static function fromReviews(Collection $reviews): self
    {
        $groups = $reviews->groupBy(fn (DigitalProductReviewEvent $review) =>
            $review->event === 'update_rejected' ? 'rejected' : $review->event)
            ->map(fn (Collection $group) => $group->pluck('notification_snapshot.title')->all());
        $notification = new self(
            $groups->count() === 1 ? $groups->keys()->first() : 'mixed',
            $reviews->pluck('notification_snapshot.title')->all(),
            $reviews->first()->reason,
        );
        $notification->groups = $groups->all();
        $notification->productIds = $reviews->pluck('digital_product_id')->unique()->values()->all();

        return $notification;
    }

    public function via(object $notifiable): array
    {
        return TelegramNotificationChannels::append(
            $notifiable,
            $this->productIds === null ? ['mail', 'database'] : ['mail'],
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

        if ($this->productIds === null) {
            return $this->titles !== [];
        }

        return DigitalProduct::query()->whereKey($this->productIds)
            ->where('user_id', $notifiable->id)->count() === count($this->productIds);
    }

    public function toMail(object $notifiable): ReactEmailMailable
    {
        $lines = $this->summaries();
        if ($this->showsReason() && $this->reason) {
            $lines[] = __('Reason: :reason', ['reason' => $this->reason]);
        }

        return ReactEmailMessage::toNotifiable(
            $notifiable,
            $this->subject(),
            $this->subject(),
            __('Hello, :name', ['name' => $notifiable->name]),
            $lines,
            $this->actionLabel(),
            url('/dashboard/items'),
        );
    }

    public function toTelegram(object $notifiable): TelegramMessage
    {
        $message = TelegramMessage::create()
            ->normal()
            ->content($this->subject());
        foreach ($this->summaries() as $line) {
            $message->line($line);
        }

        if ($this->showsReason() && $this->reason) {
            $message->line(__('Reason: :reason', ['reason' => $this->reason]));
        }

        return $message->button(
            $this->actionLabel(),
            url('/dashboard/items'),
        );
    }

    public function toDatabase(object $notifiable): array
    {
        $summaries = $this->summaries();
        $lines = array_map(
            fn (string $line, int $index) => ['content' => e($line), 'type' => $index === 0 ? 'primary' : 'secondary'],
            $summaries,
            array_keys($summaries),
        );

        if ($this->showsReason() && $this->reason) {
            $lines[] = [
                'content' => e(__('Reason: :reason', ['reason' => $this->reason])),
                'type' => 'secondary',
            ];
        }

        return [
            'mainAction' => [
                'label' => $this->actionLabel(),
                'action' => url('/dashboard/items'),
            ],
            'lines' => $lines,
        ];
    }

    private function isRejection(): bool
    {
        return $this->event === 'rejected' || isset($this->groups['rejected']);
    }

    private function showsReason(): bool
    {
        return $this->isRejection() || array_key_exists('update_reverted', $this->groups ?: [$this->event => []]);
    }

    private function subject(): string
    {
        if ($this->event === 'mixed') {
            return __('Your product review results');
        }
        if ($this->event === 'update_reverted') {
            return __('Some of your updates were rejected');
        }

        return $this->isRejection()
            ? __('Some of your products need changes')
            : __('Your products were approved');
    }

    private function actionLabel(): string
    {
        return $this->isRejection()
            ? __('Review your products')
            : __('Open your products');
    }

    private function summaries(): array
    {
        $groups = $this->groups ?: [$this->event => $this->titles];

        return array_map(fn (string $event, array $titles) => $this->summary($event, $titles),
            array_keys($groups), array_values($groups));
    }

    private function summary(string $event, array $titles): string
    {
        $count = count($titles);
        $names = implode(', ', array_slice($titles, 0, 5));

        if ($count > 5) {
            $names .= ' ' . __('and :count more', ['count' => $count - 5]);
        }

        if ($event === 'rejected') {
            return $count === 1
                ? __('Your product ":name" needs changes.', ['name' => $names])
                : __('Your :count products need changes: :names', ['count' => $count, 'names' => $names]);
        }

        if ($event === 'update_reverted') {
            return $count === 1
                ? __('Your update to ":name" was rejected. Your previous version is still live.', ['name' => $names])
                : __('Your :count updates were rejected. Your previous versions are still live: :names', ['count' => $count, 'names' => $names]);
        }

        if ($event === 'update_approved') {
            return $count === 1
                ? __('Your update to ":name" is now live.', ['name' => $names])
                : __('Your :count product updates are now live: :names', ['count' => $count, 'names' => $names]);
        }

        return $count === 1
            ? __('Your product ":name" is now live.', ['name' => $names])
            : __('Your :count products are now live: :names', ['count' => $count, 'names' => $names]);
    }
}
