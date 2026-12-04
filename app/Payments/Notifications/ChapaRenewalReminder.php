<?php

namespace App\Payments\Notifications;

use App\Models\User;
use App\Payments\Models\ChapaSubscriptionNotice;
use Common\Billing\Subscription;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use App\Mail\ReactEmailMailable;
use App\Mail\ReactEmailMessage;
use Illuminate\Notifications\Notification;

class ChapaRenewalReminder extends Notification implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [60, 300, 900];

    public ?int $noticeId = null;

    public function __construct(public Subscription $subscription, public int $daysBefore, ?int $noticeId = null)
    {
        $this->noticeId = $noticeId;
        $this->afterCommit();
    }

    public function via(mixed $notifiable): array
    {
        return ['mail'];
    }

    public function viaQueues(): array
    {
        return [
            'mail' => 'mail',
        ];
    }

    public function shouldSend(User $notifiable, string $channel): bool
    {
        if ($this->noticeId === null) {
            return $this->subscription->user_id === $notifiable->id;
        }

        return ChapaSubscriptionNotice::query()->find($this->noticeId)?->canDeliverTo($notifiable) ?? false;
    }

    public function toMail(User $notifiable): ReactEmailMailable
    {
        $subject = __('Your subscription renewal is coming up');

        return ReactEmailMessage::toNotifiable(
            $notifiable,
            $subject,
            $subject,
            __('Hello, :name', ['name' => $notifiable->name]),
            [
                __('Your :plan subscription renews in :days day(s).', [
                    'plan' => $this->subscription->product?->name ?? 'Pro',
                    'days' => $this->daysBefore,
                ]),
                __('Renew through Chapa to keep your benefits active.'),
            ],
            __('Renew subscription'),
            url('/billing'),
        );
    }

    public function toArray(mixed $notifiable): array
    {
        return [
            'lines' => [[
                'content' => __('Your subscription renews in :days day(s).', ['days' => $this->daysBefore]),
            ]],
            'buttonActions' => [[
                'label' => __('Renew subscription'),
                'action' => url('/billing'),
            ]],
        ];
    }
}
