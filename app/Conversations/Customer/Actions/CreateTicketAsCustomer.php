<?php

namespace App\Conversations\Customer\Actions;

use App\Conversations\Actions\DispatchTicketWebhooks;
use App\Conversations\Agent\Actions\ConversationsAssigner;
use App\Conversations\Agent\Notifications\Ticketing\ConversationCreatedNotif;
use App\Conversations\Email\Mailables\TicketReceivedMailable;
use App\Conversations\Events\ConversationCreated;
use App\Conversations\Events\ConversationsUpdated;
use App\Conversations\Messages\AuthorizeConversationAttachments;
use App\Conversations\Messages\CreateConversationMessage;
use App\Conversations\Models\Conversation;
use App\Conversations\Models\ConversationItem;
use App\Conversations\Models\ConversationStatus;
use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use App\Telegram\Support\TelegramNotificationPreferences;
use Illuminate\Support\Facades\DB;
use App\Team\Models\Group;
use App\Webhooks\Models\Webhook;
use Exception;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;

class CreateTicketAsCustomer
{
    public function execute(array $data, User $user, bool $notifyStaff = true): Conversation
    {
        // Reject foreign files before creating a ticket or pausing events.
        if (!empty($data['message']['attachments'])) {
            (new AuthorizeConversationAttachments())->execute(
                (int) $user->id,
                $data['message']['attachments'],
            );
        }

        // Make sure updated event is not fired until chat is fully created
        ConversationsUpdated::pauseDispatching();

        $groupId = isset($data['group_id'])
            ? Group::find($data['group_id'])?->id
            : Group::findDefault()?->id;
        $status = ConversationStatus::findOrGetDefaultOpen(
            $data['status_id'] ?? null,
        );

        $subject = $data['subject'] ?? ($data['attributes']['subject'] ?? null);
        unset($data['attributes']['subject']);
        unset($data['attributes']['description']);

        $conversation = $user->conversations()->create([
            'type' => 'ticket',
            'subject' => $subject,
            'status_id' => $status->id,
            'status_category' => $status->category,
            'group_id' => $groupId,
            'channel' => $data['channel'] ?? null,
            'received_at_email' => $data['received_at_email'] ?? null,
            'support_owner_id' => $data['support_owner_id'] ?? null,
        ]);

        if (isset($data['attributes'])) {
            $conversation->updateCustomAttributes($data['attributes']);
        }

        $data['message']['author'] = 'user';
        $data['message']['user_id'] = $user->id;
        $message = (new CreateConversationMessage())->execute(
            $conversation,
            $data['message'],
        );

        if ($conversation->support_owner_id !== null) {
            $conversation->update([
                'assigned_to' => Conversation::ASSIGNED_AGENT,
                'assignee_id' => null,
                'group_id' => null,
            ]);
        } else {
            $conversation = ConversationsAssigner::assignConversationToFirstAvailableAgent(
                $conversation,
            );
        }

        event(new ConversationCreated($conversation));

        (new DispatchTicketWebhooks())->execute(
            $conversation,
            Webhook::EVENT_CREATED,
        );

        $this->sendTicketReceivedEmail($conversation, $message);

        if ($notifyStaff) {
            $this->notifyStaff($conversation);
        }

        return $conversation;
    }

    private function notifyStaff(Conversation $conversation): void
    {
        // Creator-owned ticket subjects and messages stay with the creator.
        $users = User::query()
            ->whereNeedsNotificationFor(ConversationCreatedNotif::NOTIF_ID)
            ->when(
                $conversation->support_owner_id !== null,
                fn ($query) => $query->whereKey($conversation->support_owner_id),
            )
            ->get();
        Notification::send($users, new ConversationCreatedNotif($conversation));

        if ($conversation->support_owner_id === null) {
            DB::transaction(function () use ($conversation, $users): void {
                $outbox = app(NotificationOutbox::class);
                foreach ($users as $user) {
                    if (TelegramNotificationPreferences::allowed($user, 'admin_support') && $user->can('update', $conversation)) {
                        $outbox->record(NotificationEventType::AdminSupportTicketOpened, $conversation->id, $user->id);
                    }
                }
            });
        }

    }

    protected function sendTicketReceivedEmail(
        Conversation $conversation,
        ConversationItem $message,
    ): void {
        if (settings('tickets.send_ticket_created_notification')) {
            try {
                Mail::send(new TicketReceivedMailable($conversation, $message));
            } catch (Exception $e) {
                if (!app()->environment('production')) {
                    throw $e;
                } else {
                    Log::error($e);
                }
            }
        }
    }
}
