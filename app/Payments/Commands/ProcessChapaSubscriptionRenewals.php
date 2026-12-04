<?php

namespace App\Payments\Commands;

use App\Payments\Models\ChapaSubscriptionNotice;
use App\Payments\Notifications\ChapaRenewalReminder;
use App\Payments\Notifications\ChapaSubscriptionStatusNotification;
use Common\Billing\Subscription;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class ProcessChapaSubscriptionRenewals extends Command
{
    protected $signature = 'billing:process-chapa-renewals';

    protected $description = 'Send Chapa renewal reminders and expire subscriptions after the grace period.';

    public function handle(): int
    {
        $now = now();
        $graceCutoff = $now->copy()->subDays(7);
        $this->sendUpcomingReminders();

        $pastDue = $this->eligible()
            ->where('renews_at', '<', $now)
            ->where('renews_at', '>=', $graceCutoff)
            ->where(fn (Builder $query) => $query->whereNull('gateway_status')->orWhere('gateway_status', '!=', 'past_due'));
        $this->applyStatus($pastDue, 'past_due', ['gateway_status' => 'past_due']);
        $this->applyStatus($this->eligible()->where('renews_at', '<', $graceCutoff), 'expired', [
            'gateway_status' => 'expired',
            'ends_at' => $now,
            'renews_at' => null,
        ]);

        return self::SUCCESS;
    }

    private function eligible(): Builder
    {
        return Subscription::query()->where('gateway_name', 'chapa')->whereNull('ends_at')->whereNotNull('renews_at');
    }

    private function sendUpcomingReminders(): void
    {
        foreach (ChapaSubscriptionNotice::REMINDERS as $days => $event) {
            $query = $this->eligible()->whereDate('renews_at', now()->addDays($days)->toDateString());
            $query->eachById(fn (Subscription $candidate) => $this->sendReminder($query, $candidate->id, $days, $event));
        }
    }

    private function sendReminder(Builder $query, int $id, int $days, string $event): void
    {
        DB::transaction(function () use ($query, $id, $days, $event): void {
            $subscription = (clone $query)->whereKey($id)->lockForUpdate()->first();
            if (!$subscription) {
                return;
            }

            $notice = ChapaSubscriptionNotice::record($subscription, $event, $subscription->renews_at);
            if ($notice->wasRecentlyCreated) {
                $subscription->user?->notify(new ChapaRenewalReminder($subscription, $days, $notice->id));
            }
        });
    }

    private function applyStatus(Builder $query, string $event, array $updates): void
    {
        $query->eachById(function (Subscription $candidate) use ($query, $event, $updates): void {
            DB::transaction(function () use ($query, $candidate, $event, $updates): void {
                $subscription = (clone $query)->whereKey($candidate->id)->lockForUpdate()->first();
                if (!$subscription) {
                    return;
                }

                $cycle = $subscription->renews_at;
                $subscription->update($updates);
                $notice = ChapaSubscriptionNotice::record($subscription, $event, $cycle);
                $subscription->user?->notify(new ChapaSubscriptionStatusNotification($event, $notice->id));
            });
        });
    }
}
