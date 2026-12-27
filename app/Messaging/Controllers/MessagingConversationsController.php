<?php

namespace App\Messaging\Controllers;

use App\Messaging\Resources\MessagingConversationResource;
use App\Messaging\Services\MessagingService;
use App\Models\User;
use App\Stores\Models\Store;
use Common\Core\BaseController;
use Illuminate\Http\Request;

class MessagingConversationsController extends BaseController
{
    public function index(Request $request, MessagingService $messaging): mixed
    {
        /** @var User $user */
        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $perPage = min(max((int) $request->query('per_page', 20), 1), 50);

        $conversations = \App\Messaging\Models\MessagingConversation::query()
            ->forUser($user)
            ->with(['store', 'customer', 'creator', 'latestMessage.sender'])
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($query) use ($search): void {
                    $query->whereHas('store', fn ($store) => $store->where('name', 'like', '%'.$search.'%'))
                        ->orWhereHas('customer', fn ($customer) => $customer->where('name', 'like', '%'.$search.'%'))
                        ->orWhereHas('creator', fn ($creator) => $creator->where('name', 'like', '%'.$search.'%'));
                });
            })
            ->orderByDesc('last_message_at')
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        return MessagingConversationResource::collection($conversations);
    }

    public function store(Request $request, MessagingService $messaging): MessagingConversationResource
    {
        /** @var User $user */
        $user = $request->user();
        $data = $request->validate(['store_id' => ['required', 'integer', 'min:1']]);
        $store = Store::query()->findOrFail($data['store_id']);

        return new MessagingConversationResource($messaging->findOrCreate($user, $store));
    }

    public function show(int $conversation, Request $request, MessagingService $messaging): MessagingConversationResource
    {
        return new MessagingConversationResource(
            $messaging->accessibleConversation($request->user(), $conversation),
        );
    }
}
