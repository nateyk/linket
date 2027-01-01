<?php

namespace App\TelegramAccess;

use App\Storefront\Jobs\DeliverStorefrontOrder;
use App\Storefront\Models\StorefrontOrder;
use Illuminate\Support\Facades\DB;

final class TelegramAccessRecovery
{
    /** Recover a canonical paid order without contacting Chapa or Telegram. */
    public function recoverDeliveries(): int
    {
        $ids = StorefrontOrder::query()
            ->where('telegram_access_order', true)
            ->where('collection_owner', StorefrontOrder::COLLECTION_OWNER_PLATFORM_CHAPA)
            ->whereIn('status', ['paid', 'completed', 'fulfilled'])->whereNotNull('paid_at')
            ->whereIn('delivery_status', ['delivering', 'failed', 'awaiting_payment'])
            ->where('updated_at', '<=', now()->subMinutes(5))
            ->whereExists(fn ($query) => $query->selectRaw('1')->from('telegram_access_grants')
                ->whereColumn('telegram_access_grants.storefront_order_id', 'storefront_orders.id'))
            ->orderBy('updated_at')->orderBy('id')->limit(10)->pluck('id');

        foreach ($ids as $id) {
            // The job rechecks the exact paid state under the order lock.
            (new DeliverStorefrontOrder((int) $id))->handle();
        }

        return $ids->count();
    }

    public function flagInterruptedOperations(): void
    {
        // A crashed worker cannot prove its remote approval succeeded.
        $this->flagStaleApprovals();
        DB::table('telegram_access_webhook_updates')->where('status', 'claimed')
            ->where('created_at', '<=', now()->subMinutes(5))
            ->orderBy('update_id')->limit(100)->update(['status' => 'failed', 'processed_at' => now()]);
    }

    private function flagStaleApprovals(): void
    {
        DB::table('telegram_access_memberships')->where('status', 'approving')
            ->where('updated_at', '<=', now()->subMinutes(5))
            ->orderBy('id')->limit(100)->update(['status' => 'approval_uncertain', 'updated_at' => now()]);
    }

    public function pruneExpiredRecords(): void
    {
        // Preserve membership and paid-grant history; prune only expired
        // secret-bearing, one-time records and old finished deduplication IDs.
        DB::table('telegram_access_link_challenges')->where('expires_at', '<=', now()->subDay())
            ->orderBy('id')->limit(100)->delete();
        DB::table('telegram_access_invites')->where('expires_at', '<=', now()->subDays(30))
            ->orderBy('id')->limit(100)->delete();
        DB::table('telegram_access_webhook_updates')->whereIn('status', ['processed', 'failed'])
            ->where('processed_at', '<=', now()->subDays(30))->orderBy('update_id')->limit(100)->delete();
    }
}
