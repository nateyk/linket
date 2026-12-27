<?php

namespace App\Messaging\Controllers;

use App\Messaging\Events\MessagingMessageCreated;
use App\Messaging\Models\MessagingConversation;
use App\Messaging\Notifications\MessagingMessageReceivedNotification;
use App\Messaging\Resources\MessagingMessageResource;
use App\Messaging\Services\MessagingService;
use Common\Core\BaseController;
use Illuminate\Http\Request;

class MessagingMessagesController extends BaseController
{
    public function index(int $conversation, Request $request, MessagingService $messaging): mixed
    {
        $model = $messaging->accessibleConversation($request->user(), $conversation);
        $perPage = min(max((int) $request->query('per_page', 50), 1), 100);
        $messages = $model->messages()
            ->with('sender')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        return MessagingMessageResource::collection($messages);
    }

    public function store(int $conversation, Request $request, MessagingService $messaging): MessagingMessageResource
    {
        $model = $messaging->accessibleConversation($request->user(), $conversation);
        $data = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:5000'],
            'client_id' => ['nullable', 'uuid'],
        ]);
        $result = $messaging->send(
            $request->user(),
            $model,
            $data['body'],
            $data['client_id'] ?? null,
        );

        if ($result['created']) {
            if (config('app.notifications_integrated', false)) {
                $messaging->recipientFor($request->user(), $model)
                    ->notify(new MessagingMessageReceivedNotification($model->id));
            }
            // Realtime is optional. When the transport is intentionally disabled,
            // the messaging UI polls for updates and must not enqueue broadcast
            // jobs that cannot be consumed by a worker in that environment.
            if (
                config('app.websockets_integrated', false) &&
                ! in_array(config('broadcasting.default'), ['log', 'null'], true)
            ) {
                MessagingMessageCreated::dispatch($result['message']);
            }
        }

        return new MessagingMessageResource($result['message']);
    }

    public function markRead(int $conversation, Request $request, MessagingService $messaging): \Illuminate\Http\Response
    {
        $model = $messaging->accessibleConversation($request->user(), $conversation);
        $messaging->markRead($request->user(), $model);

        return response()->noContent();
    }
}
