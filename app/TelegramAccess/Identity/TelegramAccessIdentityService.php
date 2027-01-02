<?php

namespace App\TelegramAccess\Identity;

use App\Models\User;
use Carbon\CarbonImmutable;
use DomainException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

final class TelegramAccessIdentityService
{
    private const CHALLENGES = 'telegram_access_link_challenges';
    private const IDENTITIES = 'telegram_access_identities';

    public function issue(int $userId): TelegramAccessLinkChallenge
    {
        return DB::transaction(function () use ($userId): TelegramAccessLinkChallenge {
            $this->lockEligibleUser($userId);
            throw_if($this->identityExists($userId), DomainException::class, 'Telegram access is already connected.');

            DB::table(self::CHALLENGES)->where('user_id', $userId)
                ->whereNull('confirmed_at')->whereNull('invalidated_at')
                ->update(['invalidated_at' => now()]);

            $challenge = new TelegramAccessLinkChallenge(
                (string) Str::uuid(),
                'ta_' . Str::random(48),
                now()->addMinutes(10),
            );
            DB::table(self::CHALLENGES)->insert([
                'public_id' => $challenge->id,
                'user_id' => $userId,
                'token_hash' => hash('sha256', $challenge->token),
                'expires_at' => $challenge->expiresAt,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return $challenge;
        }, 3);
    }

    /**
     * Internal bot adapter only: after authenticating the webhook, send the
     * returned code to the exact private Telegram sender, never to a group.
     * Capture is not an identity binding. The browser must confirm the code.
     */
    public function captureFromPrivateMessage(string $plainToken, array $message): ?string
    {
        $telegramId = PrivateTelegramSender::idFromMessage($message);
        if (!$telegramId || !preg_match('/\Ata_[A-Za-z0-9]{48}\z/D', $plainToken)) {
            return null;
        }

        $tokenHash = hash('sha256', $plainToken);
        $candidate = DB::table(self::CHALLENGES)->where('token_hash', $tokenHash)->first(['user_id']);
        if (!$candidate) {
            return null;
        }

        return DB::transaction(function () use ($candidate, $tokenHash, $telegramId): ?string {
            $this->lockEligibleUser((int) $candidate->user_id);
            $challenge = DB::table(self::CHALLENGES)->where('token_hash', $tokenHash)->lockForUpdate()->first();

            if (!$this->isOpen($challenge) || $challenge->captured_at !== null) {
                return null;
            }

            $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
            DB::table(self::CHALLENGES)->where('id', $challenge->id)->update([
                'candidate_telegram_user_id' => $telegramId,
                'confirmation_hash' => Hash::make($code),
                'captured_at' => now(),
                'updated_at' => now(),
            ]);

            return $code;
        }, 3);
    }

    public function confirm(int $userId, string $challengeId, string $code): bool
    {
        return DB::transaction(function () use ($userId, $challengeId, $code): bool {
            $this->lockEligibleUser($userId);
            $challenge = DB::table(self::CHALLENGES)->where('public_id', $challengeId)
                ->where('user_id', $userId)->lockForUpdate()->first();

            if (!$this->isOpen($challenge) || $challenge->captured_at === null) {
                return false;
            }

            if (!$this->matchesCode($challenge, $code)) {
                $this->recordFailedAttempt($challenge);

                return false;
            }

            return $this->bindIdentity($challenge);
        }, 3);
    }

    private function bindIdentity(object $challenge): bool
    {
        // The two unique keys also protect simultaneous confirmation of the
        // same numeric account by different Linket users. No replacement.
        $inserted = DB::table(self::IDENTITIES)->insertOrIgnore([
            'user_id' => $challenge->user_id,
            'telegram_user_id' => $challenge->candidate_telegram_user_id,
            'confirmed_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table(self::CHALLENGES)->where('id', $challenge->id)->update([
            ($inserted === 1 ? 'confirmed_at' : 'invalidated_at') => now(),
            'confirmation_hash' => null,
            'updated_at' => now(),
        ]);

        return $inserted === 1;
    }

    private function matchesCode(object $challenge, string $code): bool
    {
        return preg_match('/\A[0-9]{6}\z/D', $code) === 1
            && is_string($challenge->confirmation_hash)
            && Hash::check($code, $challenge->confirmation_hash);
    }

    private function recordFailedAttempt(object $challenge): void
    {
        $attempts = (int) $challenge->failed_attempts + 1;
        DB::table(self::CHALLENGES)->where('id', $challenge->id)->update([
            'failed_attempts' => $attempts,
            'invalidated_at' => $attempts >= 5 ? now() : null,
            'updated_at' => now(),
        ]);
    }

    private function isOpen(?object $challenge): bool
    {
        return $challenge !== null && $challenge->confirmed_at === null
            && $challenge->invalidated_at === null
            && CarbonImmutable::parse($challenge->expires_at)->isFuture();
    }

    private function identityExists(int $userId): bool
    {
        return DB::table(self::IDENTITIES)->where('user_id', $userId)->exists();
    }

    private function lockEligibleUser(int $userId): void
    {
        $user = User::query()->lockForUpdate()->findOrFail($userId);
        throw_unless($user->email_verified_at !== null, DomainException::class, 'Verify your Linket email first.');
        throw_unless(filled($user->email), DomainException::class, 'Verify your Linket email first.');
        throw_if($user->isBanned(), DomainException::class, 'This Linket account is unavailable.');
    }
}
