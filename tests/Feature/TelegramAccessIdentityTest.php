<?php

namespace Tests\Feature;

use App\Models\User;
use App\TelegramAccess\Identity\TelegramAccessIdentityService;
use DomainException;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TelegramAccessIdentityTest extends TestCase
{
    use DatabaseTransactions;

    public function testPrivateStartRequiresConfirmationByCorrectLinketAccount(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $other = User::factory()->create(['email_verified_at' => now()]);
        $service = app(TelegramAccessIdentityService::class);
        $challenge = $service->issue($user->id);
        $stored = DB::table('telegram_access_link_challenges')->where('public_id', $challenge->id)->first();
        $this->assertSame(hash('sha256', $challenge->token), $stored->token_hash);
        $this->assertNotSame($challenge->token, $stored->token_hash);
        $this->assertNull($service->captureFromPrivateMessage('ta_invalid', $this->privateMessage(1001)));
        $this->assertNull($service->captureFromPrivateMessage('ta_' . str_repeat('a', 48), $this->privateMessage(1001)));
        $this->assertNull($service->captureFromPrivateMessage($challenge->token, ['chat' => ['id' => 1001, 'type' => 'private']]));
        $this->assertNull($service->captureFromPrivateMessage($challenge->token, $this->privateMessage(1001, chatType: 'group')));
        $this->assertNull($service->captureFromPrivateMessage($challenge->token, $this->privateMessage(1001, chatId: 1002)));
        $this->assertNull($service->captureFromPrivateMessage($challenge->token, $this->privateMessage(1001, isBot: true)));
        $this->assertFalse($service->confirm($user->id, $challenge->id, '123456'));

        $code = $service->captureFromPrivateMessage($challenge->token, $this->privateMessage(1001));
        $this->assertMatchesRegularExpression('/^[0-9]{6}$/', $code);
        $this->assertNull($service->captureFromPrivateMessage($challenge->token, $this->privateMessage(1001)));
        $this->assertDatabaseMissing('telegram_access_identities', ['user_id' => $user->id]);
        $this->assertNotSame($code, DB::table('telegram_access_link_challenges')->where('public_id', $challenge->id)->value('confirmation_hash'));
        $this->assertFalse($service->confirm($other->id, $challenge->id, $code));
        $this->assertFalse($service->confirm($user->id, $challenge->id, $this->wrongCode($code)));
        $this->assertTrue($service->confirm($user->id, $challenge->id, $code));
        $this->assertFalse($service->confirm($user->id, $challenge->id, $code));
        $this->assertDatabaseHas('telegram_access_identities', ['user_id' => $user->id, 'telegram_user_id' => 1001]);
        $this->expectException(DomainException::class);
        $service->issue($user->id);
    }

    public function testExpirySupersessionAndAttemptLimitCannotBeBypassed(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $service = app(TelegramAccessIdentityService::class);
        $expired = $service->issue($user->id);
        DB::table('telegram_access_link_challenges')->where('public_id', $expired->id)->update(['expires_at' => now()->subMinute()]);
        $this->assertNull($service->captureFromPrivateMessage($expired->token, $this->privateMessage(1002)));

        $old = $service->issue($user->id);
        $oldCode = $service->captureFromPrivateMessage($old->token, $this->privateMessage(1002));
        $new = $service->issue($user->id);
        $this->assertFalse($service->confirm($user->id, $old->id, $oldCode));
        $code = $service->captureFromPrivateMessage($new->token, $this->privateMessage(1002));
        for ($i = 0; $i < 5; $i++) {
            $this->assertFalse($service->confirm($user->id, $new->id, $this->wrongCode($code)));
        }
        $this->assertFalse($service->confirm($user->id, $new->id, $code));
        $this->assertDatabaseHas('telegram_access_link_challenges', ['public_id' => $new->id, 'failed_attempts' => 5]);
        $this->assertDatabaseMissing('telegram_access_identities', ['user_id' => $user->id]);

        $late = $service->issue($user->id);
        $lateCode = $service->captureFromPrivateMessage($late->token, $this->privateMessage(1002));
        DB::table('telegram_access_link_challenges')->where('public_id', $late->id)->update(['expires_at' => now()->subMinute()]);
        $this->assertFalse($service->confirm($user->id, $late->id, $lateCode));
    }

    public function testIdentityCannotBeClaimedBySecondLinketAccount(): void
    {
        $first = User::factory()->create(['email_verified_at' => now()]);
        $second = User::factory()->create(['email_verified_at' => now()]);
        $service = app(TelegramAccessIdentityService::class);
        $one = $service->issue($first->id);
        $two = $service->issue($second->id);
        $a = $service->captureFromPrivateMessage($one->token, $this->privateMessage(1003));
        $b = $service->captureFromPrivateMessage($two->token, $this->privateMessage(1003));
        $this->assertTrue($service->confirm($first->id, $one->id, $a));
        $this->assertFalse($service->confirm($second->id, $two->id, $b));
        $this->assertDatabaseHas('telegram_access_identities', ['user_id' => $first->id, 'telegram_user_id' => 1003]);
        $this->assertDatabaseMissing('telegram_access_identities', ['user_id' => $second->id]);
    }

    public function testUnverifiedUserCannotIssueChallenge(): void
    {
        $user = User::factory()->create(['email_verified_at' => null]);
        $this->expectException(DomainException::class);
        app(TelegramAccessIdentityService::class)->issue($user->id);
    }

    private function privateMessage(int $id, ?int $chatId = null, string $chatType = 'private', bool $isBot = false): array
    {
        return [
            'from' => ['id' => $id, 'is_bot' => $isBot],
            'chat' => ['id' => $chatId ?? $id, 'type' => $chatType],
        ];
    }

    private function wrongCode(string $code): string
    {
        return ($code[0] === '0' ? '1' : '0') . substr($code, 1);
    }
}
