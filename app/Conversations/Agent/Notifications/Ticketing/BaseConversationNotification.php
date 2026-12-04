<?php

namespace App\Conversations\Agent\Notifications\Ticketing;

use App\Mail\ReactEmailMailable;
use App\Mail\ReactEmailMessage;
use App\Conversations\Models\Conversation;
use App\Models\User;
use Common\Notifications\NotificationPreferences;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueueAfterCommit;
use Illuminate\Notifications\Messages\BroadcastMessage;
use Illuminate\Notifications\Slack\SlackMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Notifications\Slack\BlockKit\Blocks\ActionsBlock;

abstract class BaseConversationNotification extends Notification implements
    ShouldQueueAfterCommit
{
    use Queueable;

    /**
     * Provided by extending class.
     */
    public const NOTIF_ID = null;

    abstract protected function mainAction(): array;
    abstract protected function image(): string|null;
    abstract protected function lines(User $notifiable): array;
    abstract protected function conversationIds(): array;

    public function via(User $notifiable): array
    {
        $notifiable->loadMissing('roles');
        $ids = $this->conversationIds();
        $conversations = Conversation::query()->whereKey($ids)->get();
        if ($conversations->isEmpty() || $conversations->count() !== count($ids)
            || !$conversations->every(fn (Conversation $conversation) => $notifiable->can('update', $conversation))) {
            return [];
        }

        $hasPlatformTicket = $conversations->contains(
            fn (Conversation $conversation) => $conversation->support_owner_id === null,
        );
        if ($hasPlatformTicket && !in_array(
            static::NOTIF_ID,
            NotificationPreferences::ids(NotificationPreferences::forUser($notifiable)),
            true,
        )) {
            return [];
        }

        $selection = $notifiable->notificationSubscriptions()
            ->where('notif_id', static::NOTIF_ID)
            ->first()?->channels ?? [];

        $channels = [];
        if (($selection['browser'] ?? false) === true) {
            $channels = ['database', 'broadcast'];
        }
        if (($selection['email'] ?? false) === true) {
            $channels[] = 'mail';
        }
        if (($selection['slack'] ?? false) === true
            && $hasPlatformTicket
            && $conversations->every(fn (Conversation $conversation) => $conversation->support_owner_id === null)
            && config('services.slack.notifications.bot_user_oauth_token')
            && config('services.slack.notifications.channel')) {
            $channels[] = 'slack';
        }

        return $channels;
    }

    public function shouldSend(User $notifiable, string $channel): bool
    {
        $recipient = $notifiable->fresh();

        return $recipient !== null && in_array($channel, $this->via($recipient), true);
    }

    public function toMail(User $notifiable): ReactEmailMailable
    {
        $mainAction = $this->mainAction();
        $lines = array_map(
            fn ($line) => trim(strip_tags(str_replace(['**', "\n"], ['', ' '], (string) $line))),
            $this->lines($notifiable),
        );
        $subject = method_exists($this, 'subject')
            ? $this->subject()
            : ($lines[0] ?? __('Conversation update'));

        return ReactEmailMessage::toNotifiable(
            $notifiable,
            $subject,
            $subject,
            $subject,
            $lines,
            $mainAction['label'] ?? null,
            $mainAction['action'] ?? null,
        );
    }

    public function toSlack(User $notifiable): SlackMessage
    {
        return (new SlackMessage())
            ->when($this->image(), function (SlackMessage $message) {
                $message->image($this->image());
            })
            ->text(strip_tags($this->lines($notifiable)[0]))
            ->actionsBlock(function (ActionsBlock $actions) use ($notifiable) {
                $mainAction = $this->mainAction();
                $actions
                    ->button($mainAction['label'])
                    ->url($mainAction['action']);
            });
    }

    public function toArray(User $notifiable): array
    {
        return [
            'image' => $this->image(),
            'mainAction' => $this->mainAction(),
            'lines' => array_map(
                fn($line) => ['content' => e($line)],
                $this->lines($notifiable),
            ),
        ];
    }

    public function toBroadcast(User $notifiable): BroadcastMessage
    {
        return new BroadcastMessage($this->toArray($notifiable));
    }
}
