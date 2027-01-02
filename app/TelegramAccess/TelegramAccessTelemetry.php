<?php

namespace App\TelegramAccess;

use Sentry\Event;

/**
 * The paid-access endpoints handle one-time codes, private chat identities and
 * Telegram webhook secrets. Report a scoped, allowlisted event instead of
 * transmitting arbitrary request data, stack locals, SQL spans or breadcrumbs.
 */
final class TelegramAccessTelemetry
{
    public static function error(Event $event): Event
    {
        $scope = self::scope($event);
        if ($scope === null) {
            return $event;
        }

        return self::safeMetadata(Event::createEvent($event->getId()), $event, $scope)
            ->setLevel($event->getLevel())
            ->setMessage('Telegram access operation failed (private context removed)')
            ->setFingerprint(['telegram-access-private-operation', $scope]);
    }

    public static function transaction(Event $event): ?Event
    {
        $scope = self::scope($event);
        if ($scope === null) {
            return $event;
        }

        $trace = self::safeTrace($event->getContexts()['trace'] ?? []);
        if ($trace === null) {
            return null;
        }

        return self::safeMetadata(Event::createTransaction($event->getId()), $event, $scope)
            ->setStartTimestamp($event->getStartTimestamp())
            ->setContext('trace', $trace);
    }

    private static function safeMetadata(Event $safe, Event $source, string $scope): Event
    {
        return $safe
            ->setTimestamp($source->getTimestamp())
            ->setRelease($source->getRelease())
            ->setEnvironment($source->getEnvironment())
            ->setTransaction($scope)
            ->setTag('telegram_access_privacy', 'redacted');
    }

    private static function scope(Event $event): ?string
    {
        $url = $event->getRequest()['url'] ?? '';
        $path = is_string($url) ? parse_url($url, PHP_URL_PATH) : '';
        return self::matchScope((string) $path)
            ?? self::matchScope((string) $event->getTransaction());
    }

    private static function matchScope(string $value): ?string
    {
        return match (true) {
            preg_match('~(?:^|[\s/])integrations/telegram-access/webhook(?:$|[\s/?])~', $value) === 1 => 'telegram-access.webhook',
            preg_match('~(?:^|[\s/])api/v1/telegram-access(?:$|[\s/?])~', $value) === 1 => 'telegram-access.private-api',
            preg_match('~(?:^|\s)telegram-access:(?:drain|configure-qa-webhook)(?:$|\s)~', $value) === 1 => 'telegram-access.command',
            default => null,
        };
    }

    private static function safeTrace(array $trace): ?array
    {
        $traceId = $trace['trace_id'] ?? null;
        $spanId = $trace['span_id'] ?? null;
        if (!self::validId($traceId, 32)) {
            return null;
        }
        if (!self::validId($spanId, 16)) {
            return null;
        }

        $safe = ['trace_id' => $traceId, 'span_id' => $spanId, 'op' => 'telegram.access'];
        if (self::validId($trace['parent_span_id'] ?? null, 16)) {
            $safe['parent_span_id'] = $trace['parent_span_id'];
        }

        return $safe;
    }

    private static function validId(mixed $value, int $length): bool
    {
        if (!is_string($value)) {
            return false;
        }
        return strlen($value) === $length && ctype_xdigit($value);
    }
}
