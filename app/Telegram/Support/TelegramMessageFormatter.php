<?php

namespace App\Telegram\Support;

use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutboxMessage;
use NotificationChannels\Telegram\TelegramMessage;

final class TelegramMessageFormatter
{
    public static function forEvent(NotificationOutboxMessage $event, array $data): array
    {
        $title = (string) data_get($data, 'lines.0.content', __('Linket notification'));
        $details = self::financialDetails($event, $data);
        $action = new TelegramMessageAction(
            (string) data_get($data, 'mainAction.label', __('Open Linket')),
            (string) data_get($data, 'mainAction.action', '/notifications'),
        );

        return self::format($title, $details, $action);
    }

    public static function format(string $title, array $details, TelegramMessageAction $action): array
    {
        $text = '<b>Linket</b>'."\n".'<b>'.self::escape($title, 150).'</b>';
        foreach (array_slice($details, 0, 4) as $detail) {
            $text .= "\n".self::escape($detail, 120);
        }

        return [
            'text' => $text,
            'parse_mode' => 'HTML',
            'link_preview_options' => ['is_disabled' => true],
            'reply_markup' => ['inline_keyboard' => [[[
                'text' => self::plain($action->label, 45),
                'url' => self::actionUrl($action->path),
            ]]]],
        ];
    }

    public static function legacy(string $title, array $details, TelegramMessageAction $action): TelegramMessage
    {
        $data = self::format($title, $details, $action);
        $button = $data['reply_markup']['inline_keyboard'][0][0];

        return TelegramMessage::create()
            ->content($data['text'])
            ->options(['parse_mode' => 'HTML', 'link_preview_options' => $data['link_preview_options']])
            ->button($button['text'], $button['url']);
    }

    private static function financialDetails(NotificationOutboxMessage $event, array $data): array
    {
        if (in_array($event->event_type, [NotificationEventType::ChapaSaleVerified, NotificationEventType::ChapaRefundRecorded], true)) {
            $title = $event->financial_details['product_title'] ?? null;

            return array_values(array_filter([$title, (string) data_get($data, 'lines.1.content')]));
        }

        $finance = $event->financial_details;
        if (!str_starts_with($event->event_type->value, 'withdrawal.')) {
            return [];
        }
        if (!isset($finance['amount'], $finance['currency'])) {
            return [];
        }

        $amount = (int) $finance['amount'];
        $formatted = intdiv($amount, 100).'.'.str_pad((string) ($amount % 100), 2, '0', STR_PAD_LEFT);

        return [
            __('Amount: :amount :currency', ['amount' => $formatted, 'currency' => $finance['currency']]),
            __('Withdrawal #:id', ['id' => $event->aggregate_id]),
        ];
    }

    private static function actionUrl(string $action): string
    {
        if (preg_match('#[\\\\\x00-\x20]#', $action)) {
            return url('/notifications');
        }

        $parts = parse_url($action);
        if (!$parts || !self::isAppOrigin($parts)) {
            return url('/notifications');
        }

        $path = $parts['path'] ?? '';
        if (!self::isAllowedPath($path)) {
            return url('/notifications');
        }

        return url($path.(isset($parts['query']) ? '?'.$parts['query'] : ''));
    }

    private static function isAppOrigin(array $parts): bool
    {
        if (array_intersect_key($parts, ['user' => true, 'pass' => true])) {
            return false;
        }

        $keys = ['host' => true, 'scheme' => true, 'port' => true];
        $actual = array_intersect_key($parts, $keys);
        $expected = array_intersect_key(parse_url((string) config('app.url')) ?: [], $keys);

        return $actual === [] || $actual == $expected;
    }

    private static function isAllowedPath(string $path): bool
    {
        if (preg_match('#(?:^|/)\.{1,2}(?:/|$)|%(?:2f|5c|2e|25)#i', $path)) {
            return false;
        }

        return (bool) preg_match('#^/(?:admin/|agent/conversations/|dashboard/|account-settings/|hc/tickets/|myportal/|notifications$)#', $path);
    }

    private static function escape(string $value, int $limit): string
    {
        return htmlspecialchars(self::plain($value, $limit), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    private static function plain(string $value, int $limit): string
    {
        $value = html_entity_decode($value, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $value = trim((string) preg_replace('/[\p{C}\s]+/u', ' ', $value));

        return mb_strlen($value) > $limit ? mb_substr($value, 0, $limit - 1).'…' : $value;
    }
}
