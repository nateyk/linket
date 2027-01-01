<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Models\User;
use App\Storefront\ChapaPayoutService;
use App\Storefront\Models\DigitalProductPayoutMethod;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;

/** Check the merchant catalog before reserving money, then revalidate the selected account under lock. */
final class PayoutDestinationAvailability
{
    public function verify(User $creator, ?int $accountId): DigitalProductPayoutMethod
    {
        if (settings('kyc.enabled', false)) {
            abort_unless($creator->isKycVerified(), 422, __('Complete identity verification before requesting a payout.'));
        }

        $account = $this->findApproved(
            DigitalProductPayoutMethod::query()->where('creator_id', $creator->id),
            $accountId,
        );
        $this->assertCatalogAvailable($account);

        return $account;
    }

    /** A model selection pins the verified recipient, not just the default at request time. */
    public function lockSelected(Builder $accounts, int|DigitalProductPayoutMethod|null $selection): DigitalProductPayoutMethod
    {
        $accountId = $selection instanceof DigitalProductPayoutMethod ? (int) $selection->id : $selection;
        $account = $this->findApproved($accounts->lockForUpdate(), $accountId);
        $this->requireEnabled($account);

        if ($selection instanceof DigitalProductPayoutMethod && $this->snapshot($selection) !== $this->snapshot($account)) {
            throw ValidationException::withMessages(['withdrawal_method' => __('The selected payout account changed. Choose an available account and try again.')]);
        }

        return $account;
    }

    private function findApproved(Builder $accounts, ?int $accountId): ?DigitalProductPayoutMethod
    {
        $accounts->with('withdrawalMethod')
            ->where('is_active', true)
            ->where('status', DigitalProductPayoutMethod::STATUS_ACTIVE)
            ->whereNotNull('approved_at');

        return $accountId
            ? $accounts->where('id', $accountId)->first()
            : $accounts->orderByDesc('is_default')->latest('id')->first();
    }

    private function requireEnabled(?DigitalProductPayoutMethod $account): string
    {
        if (!$account || !$account->withdrawalMethod?->is_active) {
            throw ValidationException::withMessages(['withdrawal_method' => __('Choose an active withdrawal method before requesting a payout.')]);
        }

        $code = ChapaPayoutService::canonicalBankCode((string) $account->bank_code);
        if ($code === null) {
            throw ValidationException::withMessages(['withdrawal_method' => __('This bank is no longer supported by Chapa. Choose another approved payout account.')]);
        }
        if (!ChapaPayoutService::bankEnabled($code)) {
            throw ValidationException::withMessages(['withdrawal_method' => __('The selected payout account is disabled. Choose another available account.')]);
        }

        return $code;
    }

    private function assertCatalogAvailable(?DigitalProductPayoutMethod $account): void
    {
        $code = $this->requireEnabled($account);
        try {
            $available = app(ChapaPayoutService::class)->availableBankOptions();
        } catch (\Throwable) {
            throw ValidationException::withMessages(['withdrawal_method' => __('Payout availability could not be verified. Please try again shortly.')]);
        }

        if (!in_array($code, array_column($available, 'code'), true)) {
            throw ValidationException::withMessages(['withdrawal_method' => __('This bank or wallet is currently unavailable. Choose another available payout account or try again later.')]);
        }
    }

    private function snapshot(DigitalProductPayoutMethod $account): array
    {
        // Kept only in memory for the duration of the request, never logged or serialized.
        return [
            $account->id,
            $account->withdrawal_method_id,
            $account->bank_code,
            $account->account_holder,
            $account->destination,
            $account->review_version,
        ];
    }
}
