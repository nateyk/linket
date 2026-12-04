<?php

namespace App\Notifications;

enum AdminOperationalSignal: string
{
    case WebhookSignatures = 'webhook_signatures';
    case WebhookFailures = 'webhook_failures';
    case QueueFailures = 'queue_failures';
    case MailFailures = 'mail_failures';
    case SchedulerHeartbeat = 'scheduler_heartbeat';
    case Reconciliation = 'reconciliation';
    case TelegramDelivery = 'telegram_delivery';

    public function label(): string
    {
        return match ($this) {
            self::WebhookSignatures => __('repeated invalid Chapa webhook signatures'),
            self::WebhookFailures => __('repeated Chapa webhook verification failures'),
            self::QueueFailures => __('repeated job failures'),
            self::MailFailures => __('repeated mail job failures'),
            self::SchedulerHeartbeat => __('scheduler heartbeat missing'),
            self::Reconciliation => __('marketplace reconciliation discrepancies'),
            self::TelegramDelivery => __('Telegram deliveries repeatedly failing'),
        };
    }

    public function action(): string
    {
        return match ($this) {
            self::Reconciliation => '/admin/financial/reconciliation',
            self::TelegramDelivery => '/admin/settings/integrations',
            default => '/admin/financial/payment-activity',
        };
    }
}
