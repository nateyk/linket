<?php

declare(strict_types=1);

namespace App\Storefront\Ledger;

use App\Storefront\Models\PayoutRequest;
use App\Storefront\Models\StorefrontJournalEntry;
use App\Storefront\Services\MarketplaceEvidenceJournal;
use RuntimeException;

/** Called inside the journal transaction before any terminal payout posting. */
final class PayoutJournalGuard
{
    public function assertTerminalPosting(JournalEntryData $entry): void
    {
        if ($entry->sourceType !== 'payout') {
            return;
        }
        if (!in_array($entry->eventType, ['withdrawal_released', 'withdrawal_disbursed'], true)) {
            return;
        }

        $payout = PayoutRequest::query()->lockForUpdate()->findOrFail($entry->sourceId);
        $journal = app(MarketplaceEvidenceJournal::class);
        if ($journal->payout($payout, 'withdrawal_reserved') !== null) {
            throw new RuntimeException('Withdrawal reservation is missing or inconsistent; financial review required.');
        }

        $opposite = $entry->eventType === 'withdrawal_released' ? 'withdrawal_disbursed' : 'withdrawal_released';
        if ($this->exists($payout, $opposite)) {
            throw new RuntimeException('Withdrawal already has a conflicting terminal journal event.');
        }
        if ($this->exists($payout, $entry->eventType) && $journal->payout($payout, $entry->eventType) !== null) {
            throw new RuntimeException('Existing withdrawal settlement journal is inconsistent.');
        }
    }

    private function exists(PayoutRequest $payout, string $event): bool
    {
        return StorefrontJournalEntry::query()->where('source_type', 'payout')
            ->where('source_id', $payout->id)->where('event_type', $event)->exists();
    }
}
