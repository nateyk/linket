<?php namespace App\Conversations\Customer\Controllers;

use App\Attributes\Models\CustomAttribute;
use App\Conversations\Actions\ConversationEventsCreator;
use App\Conversations\Actions\ConversationListBuilder;
use App\Conversations\Customer\Actions\CreateTicketAsCustomer;
use App\Conversations\Models\Conversation;
use App\Conversations\Models\ConversationStatus;
use App\Models\User;
use App\Storefront\Models\DigitalProductPayoutMethod;
use App\Storefront\Models\DigitalProduct;
use App\Stores\Models\Store;
use Common\Auth\Actions\CreateUser;
use Common\Core\BaseController;
use Common\Database\Datasource\Datasource;
use Common\Validation\CaptchaTokenValid;
use Envato\Rules\EnvatoSupportIsNotExpired;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;

class CustomerTicketsController extends BaseController
{
    public function index()
    {
        $builder = Conversation::query()
            ->where('user_id', Auth::id())
            ->where('assigned_to', 'agent')
            ->where('type', 'ticket')
            ->when(
                request('statusId'),
                fn($query) => $query->where('status_id', request('statusId')),
            );

        $datasource = new Datasource(
            $builder,
            request()->only(['orderBy', 'orderDir', 'query', 'page']),
        );

        if (!request('orderBy')) {
            $closed = Conversation::STATUS_CLOSED;
            $datasource->order = false;
            $builder
                ->orderByRaw(
                    "CASE WHEN status_category > $closed THEN 0 ELSE 1 END",
                )
                ->orderBy('updated_at', 'desc')
                ->orderBy('id', 'desc');
        }

        $pagination = $datasource->paginate();

        return $this->success([
            'pagination' => (new ConversationListBuilder())->simplePagination(
                $pagination,
            ),
        ]);
    }

    public function show($id)
    {
        $conversation = Conversation::where('user_id', Auth::id())->findOrFail(
            $id,
        );

        $attributes = $conversation
            ->customAttributes()
            ->where('materialized', false)
            ->where(
                'permission',
                '!=',
                CustomAttribute::PERMISSION_AGENT_CAN_EDIT,
            )
            ->get()
            ->map(
                fn(CustomAttribute $attribute) => $attribute->toCompactArray(
                    'customer',
                ),
            );

        $status = $conversation->status;

        $data = [
            'id' => $conversation->id,
            'subject' => $conversation->subject,
            'status' => $status
                ? ($status->user_label ?? $status->label)
                : null,
            'updated_at' => $conversation->updated_at,
            'created_at' => $conversation->created_at,
            'status_category' => $conversation->status_category,
            'priority' => $conversation->priority,
            'user' => $conversation->user
                ? [
                    'id' => $conversation->user->id,
                    'name' => $conversation->user->name,
                    'image' => $conversation->user->image,
                ]
                : null,
            'assignee' => $conversation->assignee
                ? [
                    'id' => $conversation->assignee->id,
                    'name' => $conversation->assignee->name,
                    'image' => $conversation->assignee->image,
                ]
                : null,
        ];

        return $this->success([
            'conversation' => $data,
            'attributes' => $attributes,
        ]);
    }

    public function store()
    {
        $this->authorize('store', Conversation::class);

        $data = $this->validate(
            request(),
            [
                'email' => Auth::check()
                    ? 'nullable'
                    : 'email|unique:users,email|required',
                'subject' => 'required|min:3|max:180',
                'message.body' => 'required|string|min:3',
                'message.attachments' => 'array|max:10',
                'captcha_token' => [new CaptchaTokenValid('new_ticket')],
                'attributes' => 'array',
                'attributes.*' => '',
                'attributes.category' => [new EnvatoSupportIsNotExpired()],
                // Phase 5 creator-owned inbox. Public storefront links pass
                // their creator user id; null means platform support.
                'support_owner_id' => [
                    'nullable',
                    'integer',
                    'exists:users,id',
                    function (string $attribute, mixed $value, \Closure $fail): void {
                        if ($value === null) {
                            return;
                        }
                        $creatorId = (int) $value;
                        $isCreator = Store::query()->where('user_id', $creatorId)->exists()
                            || DigitalProduct::query()->where('user_id', $creatorId)->exists()
                            || DigitalProductPayoutMethod::query()->where('creator_id', $creatorId)->exists();
                        if (! $isCreator) {
                            $fail(__('Invalid support owner.'));
                        }
                    },
                ],
            ],
            [
                'email' => __(
                    'An account with this email already exists. Please log in to continue.',
                ),
            ],
            [
                'message.body' => 'description',
            ],
        );
        $data['channel'] = 'website';

        $user = Auth::check()
            ? Auth::user()
            : User::findBySecondaryEmail($data['email']) ??
                (new CreateUser())->execute([
                    'secondary_email' => $data['email'],
                ]);

        $conversation = (new CreateTicketAsCustomer())->execute($data, $user);

        return response()->json(['conversation' => $conversation]);
    }

    public function markConversationAsSolved(int $id)
    {
        $conversation = Conversation::where('user_id', Auth::id())->findOrFail(
            $id,
        );

        $status = ConversationStatus::getDefaultClosed();

        Conversation::changeStatus($status, [$conversation]);

        (new ConversationEventsCreator($conversation))->closedByCustomer(
            Auth::user(),
        );

        return $this->success();
    }
}
