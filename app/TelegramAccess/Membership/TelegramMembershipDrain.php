<?php

namespace App\TelegramAccess\Membership;

use Illuminate\Support\Facades\DB;
use Throwable;

final class TelegramMembershipDrain
{
    public function __construct(private readonly TelegramMembershipReconciler $reconciler) {}

    /** Bounded, fair scanning; no provider work when the dedicated feature is off. */
    public function run(): int
    {
        if (!config('telegram-access.membership_enabled')) {
            return 0;
        }

        $deadline = microtime(true) + 20;
        $members = DB::table('telegram_access_memberships')
            ->whereIn('status', ['managed', 'removing', 'removal_uncertain'])
            ->whereNotNull('managed_at')->whereNull('removed_at')
            ->where(fn ($query) => $query->whereNull('next_reconcile_at')->orWhere('next_reconcile_at', '<=', now()))
            ->orderBy('next_reconcile_at')->orderBy('id')->limit(20)->pluck('id');

        $checked = 0;
        foreach ($members as $id) {
            if (microtime(true) >= $deadline) {
                break;
            }
            $this->checkAndDefer((int) $id);
            $checked++;
        }

        return $checked;
    }

    private function checkAndDefer(int $id): void
    {
        try {
            $result = $this->reconciler->reconcile($id);
        } catch (Throwable) {
            // Do not include private IDs, provider credentials or invite tokens
            // in diagnostics. Retain the original state for the next scan.
            $result = 'blocked';
        }

        $minutes = $result === 'active_grant' ? 2 : 5;
        DB::table('telegram_access_memberships')->where('id', $id)->update([
            'next_reconcile_at' => now()->addMinutes($minutes),
        ]);
    }
}
