<?php

namespace App\Telegram\Notifications;

use App\Telegram\Support\TelegramMessageAction;
use App\Telegram\Support\TelegramMessageFormatter;
use Illuminate\Notifications\Notification;
use NotificationChannels\Telegram\TelegramMessage;

final class TelegramIntegrationTestNotification extends Notification
{
    public function via(object $notifiable): array
    {
        return ['telegram'];
    }

    public function toTelegram(object $notifiable): TelegramMessage
    {
        return TelegramMessageFormatter::legacy(
            __('TEST · Linket Telegram'),
            [__('Your private Telegram chat can receive Linket notifications.')],
            new TelegramMessageAction(__('Open Linket'), '/account-settings/integrations'),
        )->to((int) $notifiable->telegramConnection()->value('telegram_chat_id'));
    }
}
