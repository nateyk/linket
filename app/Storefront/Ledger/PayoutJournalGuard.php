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
    public function assertTerminalPosting(JournalEntryData $entry, array $lines): void
    {
        if ($entry->sourceType !== 'payout') {
            return;
        }
        if (!in_array($entry->eventType, ['withdrawal_released', 'withdrawal_disbursed'], true)) {
            return;
        }

        $payout = PayoutRequest::query()->lockForUpdate()->findOrFail($entry->sourceId);
        $this->assertPostingMatches($payout, $entry, $lines);
        $journal = app(MarketplaceEvidenceJournal::class);
        if ($journal->payout($payout, 'withdrawal_reserved') !== null) {
            throw new RuntimeException('Withdrawal reservation is missing or inconsistent; financial review required.');
        }

        $this->assertTerminalHistory($payout, $entry->eventType, $journal);
    }

    private function assertTerminalHistory(PayoutRequest $payout, string $event, MarketplaceEvidenceJournal $journal): void
    {
        $opposite = $event === 'withdrawal_released' ? 'withdrawal_disbursed' : 'withdrawal_released';
        if ($this->exists($payout, $opposite)) {
            throw new RuntimeException('Withdrawal already has a conflicting terminal journal event.');
        }
        if (!$this->exists($payout, $event)) {
            return;
        }
        if ($journal->payout($payout, $event) !== null) {
            throw new RuntimeException('Existing withdrawal settlement journal is inconsistent.');
        }
    }

    private function assertPostingMatches(PayoutRequest $payout, JournalEntryData $entry, array $lines): void
    {
        $expectedContext = [(int) $payout->creator_id, $payout->workspace_id, $payout->currency];
        if ([$entry->creatorId, $entry->workspaceId, $entry->currency] !== $expectedContext) {
            throw new RuntimeException('Withdrawal journal context does not match.');
        }

        $creditAccount = $entry->eventType === 'withdrawal_released'
            ? AccountCodes::CREATOR_AVAILABLE : AccountCodes::PLATFORM_BANK_DISBURSED;
        $expected = [
            AccountCodes::CREATOR_RESERVED => [(int) $payout->amount_cents, 0],
            $creditAccount => [0, (int) $payout->amount_cents],
        ];
        $actual = [];
        foreach ($lines as $line) {
            $context = [$line->creatorId ?? $entry->creatorId, $line->workspaceId ?? $entry->workspaceId];
            if ($context !== [$entry->creatorId, $entry->workspaceId]) {
                throw new RuntimeException('Withdrawal journal line context does not match.');
            }
            $actual[$line->accountCode] ??= [0, 0];
            $actual[$line->accountCode][0] += $line->debitCents;
            $actual[$line->accountCode][1] += $line->creditCents;
        }
        ksort($expected);
        ksort($actual);
        if ($expected !== $actual) {
            throw new RuntimeException('Withdrawal journal amount or accounts do not match.');
        }
    }

    private function exists(PayoutRequest $payout, string $event): bool
    {
        return StorefrontJournalEntry::query()->where('source_type', 'payout')
            ->where('source_id', $payout->id)->where('event_type', $event)->lockForUpdate()->first(['id']) !== null;
    }
}
