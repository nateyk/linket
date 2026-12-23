<?php

namespace App\Analytics;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Throwable;

final class CreatorConversionDelivery
{
    public function __construct(private readonly CreatorPublicationConversions $conversions) {}

    public function drain(): void
    {
        // GA accepts backdated web events for up to 72 hours.
        DB::table('creator_conversion_events')->where('status', 'pending')
            ->where('occurred_at', '<=', now()->subHours(72))
            ->update(['status' => 'expired', 'processed_at' => now()]);
        // A crash after claiming has an ambiguous outcome. Never resend it.
        DB::table('creator_conversion_events')->where('status', 'sending')
            ->where('processed_at', '<=', now()->subMinutes(10))
            ->update(['status' => 'unknown', 'processed_at' => now()]);

        if (!config('creator_analytics.measurement_protocol_secret')) {
            return;
        }

        $ids = DB::table('creator_conversion_events')->where('status', 'pending')
            ->orderBy('id')->limit(100)->pluck('id');
        foreach ($ids as $id) {
            $claimed = DB::table('creator_conversion_events')->where('id', $id)->where('status', 'pending')
                ->update(['status' => 'sending', 'processed_at' => now()]);
            if ($claimed) {
                $this->deliver((int) $id);
            }
        }
    }

    private function deliver(int $id): void
    {
        $userId = DB::table('creator_conversion_events')->where('id', $id)->value('user_id');
        if ($userId === null) {
            return;
        }
        DB::transaction(function () use ($id, $userId): void {
            // Withdrawal and delivery share the creator lock. A withdrawn grant
            // cannot be used by a worker that acquires the lock afterwards.
            DB::table('users')->where('id', $userId)->lockForUpdate()->first();
            $event = DB::table('creator_conversion_events')->where('id', $id)->lockForUpdate()->first();
            if (!$event) {
                return;
            }
            $consent = DB::table('creator_conversion_consents')->where('user_id', $userId)->lockForUpdate()->first();
            $status = $this->deliveryStatus($event, $consent);
            DB::table('creator_conversion_events')->where('id', $id)
                ->update(['status' => $status, 'processed_at' => now()]);
        });
    }

    private function deliveryStatus(object $event, ?object $consent): string
    {
        if ($event->status !== 'sending' || !$consent) {
            return 'cancelled';
        }
        if (!$consent->client_id || $consent->expires_at <= now()->toDateTimeString()) {
            return 'cancelled';
        }
        $measurementId = $this->conversions->measurementId();
        if (!$measurementId || $consent->measurement_id !== $measurementId) {
            return 'cancelled';
        }

        return $this->send($event, $consent, $measurementId);
    }

    private function send(object $event, object $consent, string $measurementId): string
    {
        try {
            $clientId = Crypt::decryptString($consent->client_id);
            $response = Http::timeout(5)->connectTimeout(3)->post(
                'https://www.google-analytics.com/mp/collect?'.http_build_query([
                    'measurement_id' => $measurementId,
                    'api_secret' => config('creator_analytics.measurement_protocol_secret'),
                ]),
                [
                    'client_id' => $clientId,
                    'timestamp_micros' => \Illuminate\Support\Carbon::parse($event->occurred_at)->getTimestamp() * 1000000,
                    'non_personalized_ads' => true,
                    'consent' => ['ad_user_data' => 'DENIED', 'ad_personalization' => 'DENIED'],
                    'events' => [['name' => CreatorPublicationConversions::EVENT]],
                ],
            );
            return $response->successful() ? 'sent' : 'failed';
        } catch (Throwable) {
            // The request may have reached GA. Retrying could duplicate it.
            return 'unknown';
        }
    }
}
