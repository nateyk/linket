<?php

namespace App\Payments\Models;

use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use Carbon\CarbonInterface;
use Common\Billing\Subscription;
use Illuminate\Database\Eloquent\Model;

final class ChapaSubscriptionNotice extends Model
{
    public const REMINDERS = [7 => 'reminder_7', 3 => 'reminder_3', 1 => 'reminder_1'];

    protected $guarded = [];

    protected $casts = ['cycle_at' => 'datetime'];

    public static function record(Subscription $subscription, string $event, CarbonInterface $cycle): self
    {
        $notice = self::query()->firstOrCreate([
            'subscription_id' => $subscription->id,
            'event' => $event,
            'cycle_at' => $cycle->toDateTimeString(),
        ], $event === 'expired' ? ['created_at' => $subscription->ends_at] : []);
        if ($notice->wasRecentlyCreated) {
            app(NotificationOutbox::class)->record(NotificationEventType::ChapaSubscriptionChanged, $notice->id, $subscription->user_id);
        }

        return $notice;
    }

    public function canDeliverTo(User $recipient): bool
    {
        $subscription = Subscription::query()->where('user_id', $recipient->id)
            ->where('gateway_name', 'chapa')->find($this->subscription_id);
        if (!$subscription) {
            return false;
        }

        return match ($this->event) {
            'activated', 'renewed' => true,
            'expired' => $subscription->gateway_status === 'expired'
                && $subscription->ends_at?->toDateTimeString() === $this->created_at?->toDateTimeString(),
            'past_due' => $subscription->gateway_status === 'past_due' && $this->sameCycle($subscription),
            default => $this->isCurrentReminder($subscription),
        };
    }

    private function isCurrentReminder(Subscription $subscription): bool
    {
        if (!$this->sameCycle($subscription) || $subscription->ends_at !== null) {
            return false;
        }

        $days = array_search($this->event, self::REMINDERS, true);

        return $days !== false && now()->addDays($days)->isSameDay($this->cycle_at);
    }

    private function sameCycle(Subscription $subscription): bool
    {
        return $subscription->renews_at?->toDateTimeString() === $this->cycle_at->toDateTimeString();
    }
}
