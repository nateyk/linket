<?php

namespace App\TelegramAccess\Http;

use App\TelegramAccess\Bot\TelegramAccessBotReader;
use App\TelegramAccess\Identity\TelegramAccessIdentityService;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class TelegramIdentityController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $actor = PrivateAccessResponse::verifiedActor($request);

        return PrivateAccessResponse::json([
            'connected' => DB::table('telegram_access_identities')->where('user_id', $actor->id)->exists(),
        ]);
    }

    public function start(Request $request, TelegramAccessIdentityService $identities, TelegramAccessBotReader $bot): JsonResponse
    {
        $actor = PrivateAccessResponse::verifiedActor($request);
        abort_unless(config('telegram-access.webhook_enabled'), 503, __('Telegram access is temporarily unavailable.'));
        try {
            $username = $this->verifiedBotUsername($bot);
            $challenge = $identities->issue($actor->id);
        } catch (DomainException) {
            throw ValidationException::withMessages(['telegram' => __('Could not start Telegram connection. If already connected, return to your purchase.')]);
        }

        return PrivateAccessResponse::json([
            'challenge_id' => $challenge->id,
            'connect_url' => sprintf('https://t.me/%s?start=%s', $username, $challenge->token),
            'expires_at' => $challenge->expiresAt->toIso8601String(),
        ], 201);
    }

    public function confirm(Request $request, TelegramAccessIdentityService $identities): JsonResponse
    {
        $actor = PrivateAccessResponse::verifiedActor($request);
        $data = $request->validate(['challenge_id' => ['required', 'uuid'], 'code' => ['required', 'string', 'regex:/\A[0-9]{6}\z/D']]);
        if (!$identities->confirm($actor->id, $data['challenge_id'], $data['code'])) {
            throw ValidationException::withMessages(['code' => __('That code is invalid or expired. Try again or start a new connection.')]);
        }

        return PrivateAccessResponse::json(['connected' => true]);
    }

    private function verifiedBotUsername(TelegramAccessBotReader $bot): string
    {
        $name = (string) config('telegram-access.bot_username');
        throw_unless(preg_match('/\A[A-Za-z][A-Za-z0-9_]{4,31}\z/D', $name), DomainException::class);
        $identity = $bot->identity();
        throw_unless(($identity['is_bot'] ?? null) === true, DomainException::class);
        throw_unless(strcasecmp((string) ($identity['username'] ?? ''), $name) === 0, DomainException::class);

        return $name;
    }
}
