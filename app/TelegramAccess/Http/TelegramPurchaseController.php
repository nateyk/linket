<?php

namespace App\TelegramAccess\Http;

use App\TelegramAccess\Membership\TelegramInviteIssuer;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Validation\ValidationException;

final class TelegramPurchaseController extends Controller
{
    public function show(Request $request, string $uuid, TelegramPurchaseAccess $access): JsonResponse
    {
        $actor = PrivateAccessResponse::verifiedActor($request);
        $order = $access->order($actor->id, $uuid);
        $grant = $access->grant($order);
        $active = $access->active($order, $grant);

        return PrivateAccessResponse::json([
            'active' => $active,
            'status' => $active ? $access->membershipStatus($order, $grant) : 'inactive',
            'starts_at' => $grant->starts_at?->toIso8601String(),
            'expires_at' => $grant->expires_at?->toIso8601String(),
            'duration_days' => $grant->duration_days,
        ]);
    }

    public function join(
        Request $request, string $uuid,
        TelegramPurchaseAccess $access, TelegramInviteIssuer $issuer,
    ): JsonResponse {
        $actor = PrivateAccessResponse::verifiedActor($request);
        abort_unless(config('telegram-access.membership_enabled'), 503, __('Telegram access is temporarily unavailable.'));
        $order = $access->order($actor->id, $uuid);
        $grant = $access->grant($order);
        abort_unless($access->active($order, $grant), 403, __('An active purchase is required.'));
        abort_if($access->membershipStatus($order, $grant) === 'connect_required', 422, __('Connect Telegram first.'));
        try {
            $link = $issuer->issue($actor->id, $grant->telegram_access_chat_id);
        } catch (DomainException) {
            throw ValidationException::withMessages(['telegram' => __('Telegram access could not be verified. Check your connection and try again.')]);
        }

        return PrivateAccessResponse::json(['join_url' => $link, 'status' => $link === null ? $access->membershipStatus($order, $grant) : 'join_pending']);
    }
}
