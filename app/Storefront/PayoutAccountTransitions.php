<?php

namespace App\Storefront;

use App\Models\User;
use App\Notifications\AdminInbox;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use App\Storefront\Models\DigitalProductPayoutMethod;
use App\Storefront\Models\PayoutAccountTransition;
use App\Storefront\Models\PayoutRequest;
use Closure;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class PayoutAccountTransitions
{
    public function revise(
        DigitalProductPayoutMethod $reference,
        array $details,
        string $destination,
        ?bool $default,
    ): DigitalProductPayoutMethod {
        return $this->withLockedAccount($reference, function (DigitalProductPayoutMethod $account) use ($details, $destination, $default): DigitalProductPayoutMethod {
            abort_unless($account->is_active, 422, __('This payout account is inactive.'));
            $this->assertNoPendingWithdrawals($account);
            $account->fill($details);

            if ($account->isDirty() || $account->destination !== $destination) {
                $this->updateDestination($account, $destination);
            }
            if ($default !== null) {
                $this->writeDefault($account, $default);
            }

            return $account;
        });
    }

    public function setDefault(DigitalProductPayoutMethod $reference): DigitalProductPayoutMethod
    {
        return $this->withLockedAccount($reference, function (DigitalProductPayoutMethod $account): DigitalProductPayoutMethod {
            abort_unless($account->is_active, 422, __('Cannot set inactive payout method as default.'));
            $this->writeDefault($account, true);

            return $account;
        });
    }

    public function deactivate(DigitalProductPayoutMethod $reference): void
    {
        $this->withLockedAccount($reference, function (DigitalProductPayoutMethod $account): void {
            if (!$account->is_active) {
                return;
            }

            $this->assertNoPendingWithdrawals($account);
            $wasDefault = $account->is_default;
            $account->update([
                'is_active' => false,
                'is_default' => false,
                'status' => DigitalProductPayoutMethod::STATUS_DEACTIVATED,
                'review_version' => $account->review_version + 1,
            ]);
            $this->record($account, PayoutAccountTransition::DEACTIVATED);

            if ($wasDefault) {
                DigitalProductPayoutMethod::query()
                    ->where('creator_id', $account->creator_id)
                    ->where('is_active', true)
                    ->latest('id')
                    ->first()
                    ?->update(['is_default' => true]);
            }
        });
    }

    public function review(DigitalProductPayoutMethod $reference, User $reviewer, array $data): DigitalProductPayoutMethod
    {
        return $this->withLockedAccount($reference, function (DigitalProductPayoutMethod $account) use ($reviewer, $data): DigitalProductPayoutMethod {
            $this->assertReviewable($account, (int) $data['review_version']);

            $approved = $data['decision'] === 'approve';
            $status = $approved ? DigitalProductPayoutMethod::STATUS_ACTIVE : DigitalProductPayoutMethod::STATUS_REJECTED;
            $needsApprovalTimestamp = $approved && $account->approved_at === null;
            if ($account->status === $status && !$needsApprovalTimestamp) {
                return $account;
            }

            $account->update([
                'status' => $status,
                'approved_by' => $approved ? $reviewer->id : null,
                'approved_at' => $approved ? now() : null,
                'review_note' => $data['note'] ?? null,
                'creator_rejection_reason' => $data['creator_rejection_reason'] ?? null,
                'review_version' => $account->review_version + 1,
            ]);
            $this->record($account, $approved ? PayoutAccountTransition::APPROVED : PayoutAccountTransition::REJECTED);

            return $account;
        });
    }

    private function assertReviewable(DigitalProductPayoutMethod $account, int $version): void
    {
        abort_unless($account->review_version === $version, 409, __('This account changed. Refresh the list before reviewing it.'));
        abort_unless($account->is_active && $account->status !== DigitalProductPayoutMethod::STATUS_DEACTIVATED, 422, __('Inactive account cannot be reviewed.'));
        $this->assertNoPendingWithdrawals($account);
        abort_unless($account->withdrawalMethod?->is_active, 422, __('This withdrawal provider is disabled.'));
        abort_unless(ChapaPayoutService::canonicalBankCode((string) $account->bank_code) !== null, 422, __('This legacy bank is not a Chapa payout destination.'));
    }

    private function updateDestination(DigitalProductPayoutMethod $account, string $destination): void
    {
        $account->update([
            'destination' => $destination,
            'status' => DigitalProductPayoutMethod::STATUS_PENDING,
            'approved_by' => null,
            'approved_at' => null,
            'review_note' => null,
            'creator_rejection_reason' => null,
            'review_version' => $account->review_version + 1,
        ]);
        $this->record($account, PayoutAccountTransition::UPDATED);
    }

    private function writeDefault(DigitalProductPayoutMethod $account, bool $default): void
    {
        if ($default) {
            DigitalProductPayoutMethod::query()
                ->where('creator_id', $account->creator_id)
                ->whereKeyNot($account->id)
                ->update(['is_default' => false]);
        }

        $account->update(['is_default' => $default]);
    }

    private function withLockedAccount(DigitalProductPayoutMethod $reference, Closure $mutate): mixed
    {
        return DB::transaction(function () use ($reference, $mutate): mixed {
            // Match the reservation path's lock order.
            User::query()->lockForUpdate()->findOrFail($reference->creator_id);
            $account = DigitalProductPayoutMethod::query()
                ->where('creator_id', $reference->creator_id)
                ->lockForUpdate()
                ->findOrFail($reference->id);

            return $mutate($account);
        }, 3);
    }

    private function assertNoPendingWithdrawals(DigitalProductPayoutMethod $account): void
    {
        $pending = PayoutRequest::query()
            ->where('digital_product_payout_method_id', $account->id)
            ->whereIn('status', ['requested', 'processing'])
            ->exists();

        if ($pending) {
            throw ValidationException::withMessages([
                'payout_method' => __('This account has an unsettled withdrawal. Wait for verified settlement before modifying it.'),
            ]);
        }
    }

    public function record(DigitalProductPayoutMethod $account, string $change): void
    {
        $previous = PayoutAccountTransition::query()->where('payout_method_id', $account->id)->latest('id')->value('id');
        $transition = PayoutAccountTransition::query()->create([
            'payout_method_id' => $account->id,
            'creator_id' => $account->creator_id,
            'change' => $change,
        ]);

        app(NotificationOutbox::class)->record(
            NotificationEventType::PayoutAccountChanged,
            $transition->id,
            $account->creator_id,
        );

        if ($previous !== null) {
            app(AdminInbox::class)->resolve(NotificationEventType::AdminPayoutAccountReviewRequested, $previous);
        }
        if (in_array($change, [PayoutAccountTransition::ADDED, PayoutAccountTransition::UPDATED], true)
            && $account->status === DigitalProductPayoutMethod::STATUS_PENDING) {
            app(AdminInbox::class)->record(NotificationEventType::AdminPayoutAccountReviewRequested, $transition->id);
        }
    }
}
