<?php

namespace App\TelegramAccess\Http;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class PrivateAccessResponse
{
    public static function verifiedActor(Request $request): User
    {
        abort_unless(config('telegram-access.ui_enabled'), 404);
        abort_if(config('telegram-access.qa_only') && $request->getHost() !== 'linket.agrigebeya.com', 404);
        $user = $request->user();
        abort_unless($user instanceof User, 401);
        abort_unless($user->email_verified_at !== null && filled($user->email), 403);
        abort_if($user->isBanned(), 403);

        return $user;
    }

    public static function json(array $data, int $status = 200): JsonResponse
    {
        return response()->json($data, $status, [
            'Cache-Control' => 'private, no-store',
            'X-Robots-Tag' => 'noindex, nofollow',
        ]);
    }
}
