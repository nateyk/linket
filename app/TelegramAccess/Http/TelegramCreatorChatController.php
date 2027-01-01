<?php

namespace App\TelegramAccess\Http;

use App\TelegramAccess\Bot\TelegramAccessChatRegistration;
use Common\Workspaces\ActiveWorkspace;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class TelegramCreatorChatController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $workspaceId = $this->ownerWorkspace($request);
        $chats = DB::table('telegram_access_chats')->where('workspace_id', $workspaceId)
            ->select(['id', 'chat_type', 'verified_at', 'disconnected_at'])->orderBy('id')->get();

        return PrivateAccessResponse::json(['chats' => $chats]);
    }

    public function connect(Request $request, TelegramAccessChatRegistration $registration): JsonResponse
    {
        $workspaceId = $this->ownerWorkspace($request);
        abort_unless(config('telegram-access.membership_enabled'), 503);
        $data = $request->validate(['telegram_chat_id' => ['required', 'integer', 'max:-1']]);
        try {
            $id = $registration->connect($request->user()->id, $workspaceId, (int) $data['telegram_chat_id']);
        } catch (DomainException) {
            throw ValidationException::withMessages(['telegram_chat_id' => __('Could not verify a private chat owned by your connected Telegram account. Check the bot permissions.')]);
        }

        return PrivateAccessResponse::json(['id' => $id], 201);
    }

    private function ownerWorkspace(Request $request): int
    {
        $actor = PrivateAccessResponse::verifiedActor($request);
        $workspace = ActiveWorkspace::get();
        abort_unless((int) $workspace->owner_id === $actor->id, 403);

        return (int) $workspace->id;
    }
}
