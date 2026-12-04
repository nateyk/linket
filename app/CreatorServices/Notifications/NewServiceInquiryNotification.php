<?php

namespace App\CreatorServices\Notifications;

use App\CreatorServices\Models\ServiceInquiry;
use App\Telegram\Support\TelegramNotificationChannels;
use App\Telegram\Support\TelegramNotificationPreferences;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use App\Mail\ReactEmailMailable;
use App\Mail\ReactEmailMessage;
use Illuminate\Notifications\Notification;
use NotificationChannels\Telegram\TelegramMessage;

class NewServiceInquiryNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [60, 300, 900];

    public function __construct(public int $inquiryId)
    {
        $this->onQueue('default');
        $this->afterCommit();
    }

    public function via(object $notifiable): array
    {
        return TelegramNotificationChannels::append(
            $notifiable,
            ['mail'],
            TelegramNotificationPreferences::SERVICE_INQUIRIES,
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
        if ($channel === 'telegram' && ! TelegramNotificationChannels::isAvailableFor(
            $notifiable,
            TelegramNotificationPreferences::SERVICE_INQUIRIES,
        )) {
            return false;
        }

        return $this->inquiry($notifiable) !== null;
    }

    public function toMail(object $notifiable): ReactEmailMailable
    {
        $inquiry = $this->inquiry($notifiable);
        $heading = __('Hello, :name', ['name' => $notifiable->name ?? __('there')]);

        if (!$inquiry) {
            return ReactEmailMessage::toNotifiable(
                $notifiable,
                __('New service inquiry'),
                __('New service inquiry'),
                $heading,
                [__('Open your dashboard to view the latest inquiries.')],
                __('View inquiry'),
                url($this->actionPath()),
            );
        }

        $lines = [
            __(':name wants to talk about your service.', ['name' => $inquiry->name]),
            __('Email: :email', ['email' => $inquiry->email]),
        ];
        if ($inquiry->phone) {
            $lines[] = __('Phone: :phone', ['phone' => $inquiry->phone]);
        }
        if ($inquiry->package) {
            $lines[] = __('Package: :package', ['package' => $inquiry->package->name]);
        }
        $lines[] = __('Message: :message', ['message' => $inquiry->message]);

        $subject = __('New inquiry for ":service"', ['service' => $inquiry->service?->title ?? __('your service')]);

        return ReactEmailMessage::toNotifiable(
            $notifiable,
            $subject,
            $subject,
            $heading,
            $lines,
            __('View inquiry'),
            url($this->actionPath()),
        );
    }

    public function toTelegram(object $notifiable): TelegramMessage
    {
        $inquiry = $this->inquiry($notifiable);
        $message = TelegramMessage::create()->normal();

        if (! $inquiry) {
            return $message
                ->content(__('New service inquiry'))
                ->line(__('Open Linket to view the latest inquiries.'))
                ->button(__('View inquiries'), url($this->actionPath()));
        }

        return $message
            ->content(__('New service inquiry'))
            ->line(__('Open Linket to view the inquiry.'))
            ->button(__('View inquiry'), url($this->actionPath()));
    }

    public function toDatabase(object $notifiable): array
    {
        $inquiry = $this->inquiry($notifiable);

        if (!$inquiry) {
            return [
                'mainAction' => [
                    'label' => __('Open dashboard'),
                    'action' => url($this->actionPath()),
                ],
                'lines' => [[
                    'content' => e(__('Open your dashboard to view the latest inquiries.')),
                    'type' => 'primary',
                ]],
            ];
        }

        return [
            'mainAction' => [
                'label' => __('View inquiry'),
                'action' => url($this->actionPath()),
            ],
            'lines' => [[
                'content' => e(__('New inquiry for ":service".', [
                    'service' => $inquiry->service?->title ?? __('your service'),
                ])),
                'type' => 'primary',
            ]],
        ];
    }

    private function actionPath(): string
    {
        return '/dashboard/services/inquiries?inquiry='.$this->inquiryId;
    }

    private function inquiry(object $notifiable): ?ServiceInquiry
    {
        return ServiceInquiry::query()
            ->with(['service', 'package'])
            ->whereHas('service', fn ($service) => $service
                ->where('user_id', $notifiable->getKey())
                ->whereNull('deleted_at'))
            ->find($this->inquiryId);
    }
}
