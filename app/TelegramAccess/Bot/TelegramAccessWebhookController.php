<?php

namespace App\TelegramAccess\Bot;

use App\TelegramAccess\Identity\PrivateTelegramSender;
use App\TelegramAccess\Identity\TelegramAccessIdentityService;
use App\TelegramAccess\Membership\TelegramJoinApproval;
use App\TelegramAccess\Membership\TelegramMemberEventRecorder;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class TelegramAccessWebhookController extends Controller
{
    public function __construct(
        private readonly TelegramAccessIdentityService $identities,
        private readonly TelegramJoinApproval $joins,
        private readonly TelegramAccessMembershipApi $api,
        private readonly TelegramMemberEventRecorder $events,
    ) {}

    public function handle(Request $request): Response
    {
        abort_unless(config('telegram-access.webhook_enabled'), 404);
        abort_if(config('telegram-access.qa_only') && $request->getHost() !== 'linket.agrigebeya.com', 404);
        $secret = (string) config('telegram-access.webhook_secret');
        $provided = (string) $request->header('X-Telegram-Bot-Api-Secret-Token', '');
        abort_unless(preg_match('/\A[A-Za-z0-9_-]{32,256}\z/D', $secret), 401);
        abort_unless(hash_equals($secret, $provided), 401);

        $payload = $request->json()->all();
        $updateId = $payload['update_id'] ?? null;
        if (!is_int($updateId) || $updateId < 0) {
            return response()->noContent();
        }
        if (is_array($payload['chat_member'] ?? null)) {
            $this->persistMembershipEvent($updateId, $payload['chat_member']);
            return response()->noContent();
        }
        if (!$this->claimUpdate($updateId)) {
            return response()->noContent();
        }

        $this->processClaimedUpdate($updateId, $payload);

        return response()->noContent();
    }

    private function persistMembershipEvent(int $updateId, array $payload): void
    {
        try {
            $this->events->record($updateId, $payload);
        } catch (Throwable) {
            // Acknowledge only after durable evidence, so Telegram can retry.
            abort(503, 'Telegram access membership evidence could not be recorded.');
        }
    }

    private function claimUpdate(int $updateId): bool
    {
        return DB::table('telegram_access_webhook_updates')->insertOrIgnore([
            'update_id' => $updateId, 'status' => 'claimed', 'created_at' => now(),
        ]) === 1;
    }

    private function processClaimedUpdate(int $updateId, array $payload): void
    {
        try {
            $this->processUpdate($updateId, $payload);
            $status = 'processed';
        } catch (Throwable) {
            // No raw payload, exception or token in logs. An uncertain provider
            // operation remains in its membership state for reconciliation.
            $status = 'failed';
        }

        DB::table('telegram_access_webhook_updates')->where('update_id', $updateId)->update([
            'status' => $status, 'processed_at' => now(),
        ]);
    }

    private function processUpdate(int $updateId, array $payload): void
    {
        if (is_array($payload['chat_join_request'] ?? null)) {
            $this->joins->handle($payload['chat_join_request'], $updateId);

            return;
        }

        if (is_array($payload['message'] ?? null)) {
            $this->privateStart($payload['message']);
        }
    }

    private function privateStart(array $message): void
    {
        $sender = PrivateTelegramSender::idFromMessage($message);
        $text = $message['text'] ?? null;
        if (!$sender || !is_string($text)) {
            return;
        }
        if (!preg_match('/\A\/start (ta_[A-Za-z0-9]{48})\z/D', $text, $matches)) {
            return;
        }

        $code = $this->identities->captureFromPrivateMessage($matches[1], $message);
        if ($code !== null) {
            $this->api->sendPrivateConfirmation($sender, $code);
        }
    }
}
