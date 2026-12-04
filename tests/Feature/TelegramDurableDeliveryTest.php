<?php

namespace Tests\Feature;

use App\Kyc\Models\KycVerification;
use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use App\Telegram\Models\TelegramConnection;
use App\Telegram\Models\TelegramDelivery;
use App\Telegram\Support\TelegramMessageAction;
use App\Telegram\Support\TelegramMessageFormatter;
use Common\Permissions\Models\Permission;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\TestCase;

final class TelegramDurableDeliveryTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        config()->set('services.telegram', [
            'enabled' => true,
            'token' => 'synthetic-test-bot-token',
            'bot_username' => 'SyntheticLinketBot',
            'webhook_secret' => 'synthetic-test-webhook',
        ]);
        Http::preventStrayRequests();
    }

    public function test_explicit_admin_opt_in_retries_using_provider_delay_without_rewriting_the_inbox(): void
    {
        [$admin, $connection] = $this->reviewer();
        Http::fake(['https://api.telegram.org/*' => Http::sequence()
            ->push(['ok' => false, 'error_code' => 429, 'parameters' => ['retry_after' => 120]], 429)
            ->push(['ok' => true, 'result' => ['message_id' => 987]], 200)]);

        $this->recordReview($admin);
        $this->artisan('telegram:drain-deliveries')->assertSuccessful();
        $delivery = TelegramDelivery::query()->sole();

        $this->assertSame('pending', $delivery->status);
        $this->assertSame('rate_limited', $delivery->error_code);
        $this->assertTrue($delivery->available_at->gte(now()->addSeconds(119)));
        $this->assertSame(1, $admin->notifications()->count());

        $this->artisan('telegram:drain-deliveries')->assertSuccessful();
        Http::assertSentCount(1);
        $this->travel(3)->minutes();
        $this->artisan('telegram:drain-deliveries')->assertSuccessful();
        $this->artisan('telegram:drain-deliveries')->assertSuccessful();

        Http::assertSentCount(2);
        Http::assertSent(fn (Request $request) => $request['chat_id'] === $connection->telegram_chat_id
            && $request['parse_mode'] === 'HTML'
            && !str_contains($request['text'], 'PRIVATE-DOC-123')
            && str_contains($request['reply_markup']['inline_keyboard'][0][0]['url'], '/admin/kyc-verifications?verification='));
        $this->assertSame('sent', $delivery->fresh()->status);
        $this->assertSame(2, $delivery->fresh()->attempts);
        $this->assertEquals(987, $delivery->fresh()->provider_message_id);
        $this->assertSame('healthy', $connection->fresh()->delivery_status);
        $this->assertSame(1, $admin->notifications()->count());
    }

    public function test_admin_preferences_are_private_to_authorized_reviewers_and_default_off(): void
    {
        [$admin] = $this->reviewer([]);
        $creator = User::factory()->create();
        $this->connection($creator, 101111, []);
        Http::fake();

        $this->recordReview($admin);
        $this->assertFalse(TelegramDelivery::query()->exists());
        $this->stateful()->actingAs($creator)->getJson('/api/v1/integrations/telegram')
            ->assertOk()->assertJsonMissingPath('telegram.preferences.admin_kyc_reviews')
            ->assertJsonPath('telegram.preferences.identity_verification', false);
        $this->patchJson('/api/v1/integrations/telegram', ['preferences' => ['admin_kyc_reviews' => true]])
            ->assertUnprocessable();
        $this->actingAs($admin)->getJson('/api/v1/integrations/telegram')
            ->assertOk()->assertJsonPath('telegram.preferences.admin_kyc_reviews', false);
    }

    public function test_queued_deliveries_skip_revoked_access_and_changed_connections(): void
    {
        [$admin, $connection] = $this->reviewer();
        Http::fake();

        $this->recordReview($admin);
        $connection->update(['generation' => Str::uuid()->toString()]);
        $this->artisan('telegram:drain-deliveries')->assertSuccessful();
        $this->assertSame('skipped', TelegramDelivery::query()->sole()->status);

        $this->recordReview($admin);
        $admin->permissions()->detach();
        $this->artisan('telegram:drain-deliveries')->assertSuccessful();
        $this->assertSame(2, TelegramDelivery::query()->where('status', 'skipped')->count());
        Http::assertNothingSent();
    }

    public function test_blocked_chat_stops_subsequent_deliveries_without_blocking_inbox(): void
    {
        [$admin, $connection] = $this->reviewer();
        Http::fake(['https://api.telegram.org/*' => Http::response(['ok' => false, 'error_code' => 403], 403)]);

        $this->recordReview($admin);
        $this->artisan('telegram:drain-deliveries')->assertSuccessful();
        $this->assertSame('failed', TelegramDelivery::query()->sole()->status);
        $this->assertSame('chat_blocked', TelegramDelivery::query()->sole()->error_code);
        $this->assertNotNull($connection->fresh()->delivery_blocked_at);

        $this->recordReview($admin);
        $this->artisan('telegram:drain-deliveries')->assertSuccessful();
        $this->assertSame(2, $admin->notifications()->count());
        Http::assertSentCount(1);
    }

    public function test_formatter_truncates_unicode_and_escapes_markup_and_external_links(): void
    {
        $data = TelegramMessageFormatter::format(
            '<i>ሊንኬት & 🙂</i>'.str_repeat('🙂', 200),
            ['<em>Text</em>'],
            new TelegramMessageAction('Review', 'https://outside.example/admin/reviews'),
        );

        $this->assertStringContainsString('&lt;i&gt;ሊንኬት &amp; 🙂&lt;/i&gt;', $data['text']);
        $this->assertStringContainsString('…', $data['text']);
        $this->assertStringNotContainsString('<em>', $data['text']);
        $this->assertTrue(mb_strlen($data['text']) < 700);
        $this->assertSame(url('/notifications'), $data['reply_markup']['inline_keyboard'][0][0]['url']);
        $this->assertTrue($data['link_preview_options']['is_disabled']);
    }

    private function reviewer(array $preferences = ['admin_kyc_reviews' => true]): array
    {
        $admin = User::factory()->create();
        $admin->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'admin.access']));

        return [$admin, $this->connection($admin, 101112, $preferences)];
    }

    private function connection(User $user, int $id, array $preferences): TelegramConnection
    {
        return $user->telegramConnection()->create([
            'telegram_user_id' => $id,
            'telegram_chat_id' => $id,
            'language_code' => 'am',
            'connected_at' => now()->subMinute(),
            'notification_preferences' => $preferences,
        ]);
    }

    private function recordReview(User $admin): void
    {
        $verification = KycVerification::query()->create([
            'user_id' => User::factory()->create()->id,
            'document_type' => KycVerification::DOCUMENT_TYPE_PASSPORT,
            'document_number' => 'PRIVATE-DOC-123',
            'documents' => [],
            'status' => KycVerification::STATUS_PENDING,
        ]);
        $outbox = app(NotificationOutbox::class);
        $outbox->record(NotificationEventType::KycReviewRequested, $verification->id, $admin->id);
        $outbox->record(NotificationEventType::KycReviewRequested, $verification->id, $admin->id);
        $this->artisan('notifications:drain-outbox')->assertSuccessful();
    }

    private function stateful(): static
    {
        return $this->withSession(['_token' => 'test-telegram-token'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'test-telegram-token');
    }
}
