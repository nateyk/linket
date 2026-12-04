<?php

namespace App\Storefront\Notifications;

use App\Mail\ReactEmailMailable;
use App\Mail\ReactEmailMessage;
use App\Storefront\Models\StorefrontOrder;
use App\Telegram\Support\TelegramNotificationChannels;
use App\Telegram\Support\TelegramMessageAction;
use App\Telegram\Support\TelegramMessageFormatter;
use App\Telegram\Support\TelegramNotificationPreferences;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Notification;
use NotificationChannels\Telegram\TelegramMessage;

final class ChapaCreatorSaleNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [60, 300, 900];

    public function __construct(public int $orderId, public bool $telegramViaOutbox = false)
    {
        $this->onQueue('mail');
        $this->afterCommit();
    }

    public function via(object $notifiable): array
    {
        return $this->telegramViaOutbox ? ['mail'] : TelegramNotificationChannels::append(
            $notifiable,
            ['mail'],
            TelegramNotificationPreferences::VERIFIED_SALES,
        );
    }

    public function viaQueues(): array
    {
        return [
            'mail' => 'mail',
            'telegram' => 'default',
        ];
    }

    public function shouldSend(object $notifiable, string $channel): bool
    {
        if ($channel === 'telegram' && ($this->telegramViaOutbox || !TelegramNotificationChannels::isAvailableFor(
            $notifiable,
            TelegramNotificationPreferences::VERIFIED_SALES,
        ))) {
            return false;
        }

        return $this->order($notifiable) !== null;
    }

    public function toTelegram(object $notifiable): TelegramMessage
    {
        $order = $this->order($notifiable);
        $facts = $order ? [$order->product?->title ?? __('Digital product'), __(':amount :currency verified', [
            'amount' => number_format($order->gross_amount_cents / 100, 2),
            'currency' => strtoupper((string) $order->currency),
        ])] : [];

        return TelegramMessageFormatter::legacy(
            __('You made a sale on Linket'),
            $facts,
            new TelegramMessageAction(
                $order ? __('View order') : __('View orders'),
                $order ? '/dashboard/orders?search='.rawurlencode($order->uuid) : '/dashboard/orders',
            ),
        );
    }

    public function toMail(object $notifiable): ReactEmailMailable
    {
        $order = $this->order($notifiable);
        $name = is_string($notifiable->name ?? null) && $notifiable->name !== ''
            ? $notifiable->name
            : __('there');
        $product = $order?->product?->title ?? __('your product');
        $amount = $order
            ? number_format($order->gross_amount_cents / 100, 2).' '.strtoupper((string) $order->currency)
            : '';
        $subject = __('You made a sale on Linket');

        return ReactEmailMessage::toNotifiable(
            $notifiable,
            $subject,
            $subject,
            __('Hello, :name', ['name' => $name]),
            [
                __('A buyer paid for :product.', ['product' => $product]),
                __('Amount: :amount', ['amount' => $amount]),
                __('Order: :order', ['order' => $order?->uuid ?? '']),
            ],
            __('View orders'),
            url('/dashboard/orders'),
        );
    }

    private function order(object $notifiable): ?StorefrontOrder
    {
        return StorefrontOrder::query()
            ->with('product')
            ->whereKey($this->orderId)
            ->where('creator_id', $notifiable->getKey())
            ->where('status', 'paid')
            ->where('payment_gateway', 'chapa')
            ->first();
    }
}
