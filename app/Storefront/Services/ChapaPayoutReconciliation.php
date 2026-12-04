<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Payments\Chapa\Exceptions\ChapaTransferVerificationException;
use App\Storefront\Models\StorefrontPayoutIntent;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/** Scheduled verification only. Never dispatches a transfer or releases funds directly. */
final class ChapaPayoutReconciliation
{
    public function run(StorefrontPayoutIntent $candidate, StorefrontPayoutProcessingService $processor): bool
    {
        if (!$this->claim($candidate->id)) {
            return false;
        }

        try {
            $fresh = $processor->verifyPayout($candidate);
        } catch (Throwable $error) {
            $this->recordFailure($candidate->id, $error);

            return false;
        }

        $terminal = $fresh->isSuccessful() || $fresh->isFailed();
        $this->recordOutcome($candidate->id, $terminal ? 'terminal' : 'pending');

        return $terminal;
    }

    private function claim(int $id): bool
    {
        return DB::transaction(function () use ($id): bool {
            $intent = StorefrontPayoutIntent::query()->lockForUpdate()->findOrFail($id);
            if (!$intent->isPending() || ($intent->next_verification_at !== null && $intent->next_verification_at->isFuture())) {
                return false;
            }

            // Lease expires after a crash; HTTP is never performed under a DB lock.
            $intent->update(['next_verification_at' => now()->addMinutes(10)]);
            $this->appendEvent($intent, 'started');

            return true;
        });
    }

    private function recordOutcome(int $id, string $outcome): void
    {
        DB::transaction(function () use ($id, $outcome): void {
            $intent = StorefrontPayoutIntent::query()->lockForUpdate()->findOrFail($id);
            $intent->update([
                'verification_failures' => 0,
                'next_verification_at' => $intent->isPending() ? now()->addMinutes(10) : null,
            ]);
            $this->appendEvent($intent, $outcome);
        });
    }

    private function recordFailure(int $id, Throwable $error): void
    {
        $provider = $error instanceof ChapaTransferVerificationException ? $error : null;
        $code = $provider?->errorCode ?? 'verification_unconfirmed';

        DB::transaction(function () use ($id, $provider, $code): void {
            $intent = StorefrontPayoutIntent::query()->lockForUpdate()->findOrFail($id);
            if ($intent->isPending()) {
                $failures = min(1000, (int) $intent->verification_failures + 1);
                $seconds = max(600 * (2 ** min(5, $failures - 1)), $provider?->retryAfterSeconds ?? 0);
                $intent->update([
                    'verification_failures' => $failures,
                    'next_verification_at' => now()->addSeconds(min(86400, $seconds)),
                ]);
            }
            $this->appendEvent($intent, 'unconfirmed', $code, $provider?->httpStatus);
        });

        Log::warning('marketplace.reconciliation.payout_intent_failed', [
            'intent_id' => $id,
            'error_code' => $code,
            'http_status' => $provider?->httpStatus,
        ]);
    }

    private function appendEvent(StorefrontPayoutIntent $intent, string $outcome, ?string $code = null, ?int $http = null): void
    {
        DB::table('storefront_payout_verification_events')->insert([
            'payout_intent_id' => $intent->id,
            'outcome' => $outcome,
            'intent_status' => $intent->status,
            'error_code' => $code,
            'http_status' => $http,
            'next_verification_at' => $intent->next_verification_at,
            'created_at' => now(),
        ]);
    }
}
