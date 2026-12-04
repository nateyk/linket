<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Storefront\ChapaPayoutService;
use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Notifications\CreatorFinanceNotifications;
use App\Storefront\Support\EtbMajorAmount;
use RuntimeException;

/**
 * Chapa v1 verification is an authenticated lookup, not a transfer receipt.
 * A terminal response must match the persisted payout before touching funds.
 */
final class ChapaV1TransferVerificationGuard
{
    /** @param array<string, mixed> $response */
    public function status(StorefrontPayoutIntent $intent, array $response): string
    {
        $data = self::verifiedTransferDetails($response);
        $this->assertChargeWhenPresent($data);
        $this->assertMerchantContext($intent, $response, $data);
        $this->assertExplicitReferences($intent, $data);
        $this->assertTransferIdentity($intent, $data);
        $this->assertRecipientWhenPresent($intent, $data);

        return strtolower(trim((string) ($data['status'] ?? '')));
    }

    /**
     * Chapa v1 may wrap one transfer record in a one-element data array,
     * or return the raw queued reference string for in-flight test transfers.
     *
     * @param array<string, mixed> $response
     * @return array<string, mixed>
     */
    public static function verifiedTransferDetails(array $response): array
    {
        if (strtolower((string) ($response['status'] ?? '')) !== 'success') {
            throw new RuntimeException('Chapa did not confirm a successful transfer verification lookup.');
        }

        $data = self::unwrapSingleRecord($response['data'] ?? null);

        if (is_string($data) && trim($data) !== '') {
            return [
                'reference' => trim($data),
                'status' => 'queued',
            ];
        }

        if (!is_array($data) || array_is_list($data)) {
            throw new RuntimeException('Chapa did not return verifiable transfer details.');
        }

        return $data;
    }

    private static function unwrapSingleRecord(mixed $data): mixed
    {
        while (is_array($data) && array_is_list($data)) {
            if (count($data) !== 1) {
                throw new RuntimeException('Chapa did not return one unambiguous transfer record.');
            }
            $data = $data[0];
        }

        return $data;
    }

    private function assertChargeWhenPresent(array $data): void
    {
        // A missing or null charge does not establish fee allocation. A supplied
        // charge must be a valid, nonnegative major-unit monetary amount.
        if (isset($data['charge']) && EtbMajorAmount::cents($data['charge']) === null) {
            throw new RuntimeException('Chapa verification contains an invalid transfer charge.');
        }
    }

    private function assertMerchantContext(StorefrontPayoutIntent $intent, array $response, array $data): void
    {
        $mode = $intent->merchant_mode;
        if ($mode === null) {
            return;
        }

        if (($response[CreatorFinanceNotifications::MODE_FIELD] ?? null) !== $mode
            || (isset($data['mode']) && $data['mode'] !== $mode)) {
            throw new RuntimeException('Chapa verification merchant mode does not match the originating payout.');
        }
    }

    private function assertExplicitReferences(StorefrontPayoutIntent $intent, array $data): void
    {
        foreach (['tx_ref', 'merchant_reference'] as $field) {
            if (isset($data[$field]) && !hash_equals((string) $intent->merchant_reference, (string) $data[$field])) {
                throw new RuntimeException('Transfer verification details do not match the approved withdrawal.');
            }
        }

        // Older queued responses may store the merchant reference in chapa_reference.
        // Only enforce the provider identifier when a distinct ID has been recorded.
        if (filled($intent->chapa_reference) && $intent->chapa_reference !== $intent->merchant_reference
            && isset($data['chapa_transfer_id'])
            && !hash_equals((string) $intent->chapa_reference, (string) $data['chapa_transfer_id'])) {
            throw new RuntimeException('Transfer verification details do not match the approved withdrawal.');
        }
    }

    /** @param array<string, mixed> $data */
    private function assertTransferIdentity(StorefrontPayoutIntent $intent, array $data): void
    {
        $matchesMerchantRef = (isset($data['tx_ref']) && hash_equals((string) $intent->merchant_reference, (string) $data['tx_ref']))
            || (isset($data['merchant_reference']) && hash_equals((string) $intent->merchant_reference, (string) $data['merchant_reference']))
            || (isset($data['reference']) && hash_equals((string) $intent->merchant_reference, (string) $data['reference']));

        $matchesChapaRef = filled($intent->chapa_reference) && (
            (isset($data['chapa_transfer_id']) && hash_equals((string) $intent->chapa_reference, (string) $data['chapa_transfer_id']))
            || (isset($data['reference']) && hash_equals((string) $intent->chapa_reference, (string) $data['reference']))
        );

        if (!$matchesMerchantRef && !$matchesChapaRef) {
            throw new RuntimeException('Transfer verification details do not match the approved withdrawal.');
        }

        $status = strtolower(trim((string) ($data['status'] ?? '')));
        $amount = (string) ($data['amount'] ?? '');
        $currency = strtoupper((string) ($data['currency'] ?? ''));

        if (in_array($status, ['pending', 'queued', 'processing'], true) && $amount === '' && $currency === '') {
            return;
        }

        $amountCents = EtbMajorAmount::cents($data['amount'] ?? null);
        if ($currency !== strtoupper((string) $intent->currency)
            || ($amountCents !== $intent->amount_cents && !$this->matchesAmountWithCharge($intent, $data, $status, $amountCents))) {
            throw new RuntimeException('Transfer verification details do not match the approved withdrawal.');
        }
    }

    /** @param array<string, mixed> $data */
    private function matchesAmountWithCharge(StorefrontPayoutIntent $intent, array $data, string $status, ?int $amountCents): bool
    {
        $successfulWallet = in_array($status, ['success', 'successful'], true)
            && in_array($intent->withdrawal_code, ['telebirr', 'cbebirr'], true);
        $supportedStatus = ($successfulWallet || in_array($status, ['failed/cancelled', 'failed'], true))
            && strtoupper((string) $intent->currency) === 'ETB';
        if (!$supportedStatus || $amountCents === null || $amountCents <= 0
            || !isset($data['account_number'])
            || ($data['tx_ref'] ?? null) !== $intent->merchant_reference) {
            return false;
        }

        $chargeCents = EtbMajorAmount::cents($data['charge'] ?? null);
        $mode = $data['mode'] ?? null;

        return $chargeCents !== null && $chargeCents > 0
            && $amountCents + $chargeCents === $intent->amount_cents
            && in_array($mode, ['test', 'live'], true)
            && $mode === ($intent->merchant_mode ?? app(ChapaV1PayoutMode::class)->mode());
    }

    /** @param array<string, mixed> $data */
    private function assertRecipientWhenPresent(StorefrontPayoutIntent $intent, array $data): void
    {
        if (!array_key_exists('account_number', $data)) {
            return; // Chapa's v1 docs do not promise this field on verification.
        }

        $wallet = in_array($intent->withdrawal_code, ChapaPayoutService::WALLET_CODES, true);
        $actual = $this->normalizedAccount((string) $data['account_number'], $wallet);
        $expected = $this->normalizedAccount((string) $intent->destination_snapshot, $wallet);

        if ($expected === '' || !hash_equals($expected, $actual)) {
            throw new RuntimeException('Chapa verified a different recipient account.');
        }
    }

    private function normalizedAccount(string $value, bool $wallet): string
    {
        $digits = preg_replace('/[\s+\-]/', '', $value);
        if ($wallet && preg_match('/^0([79]\d{8})$/', $digits ?? '', $matches)) {
            return '251'.$matches[1];
        }

        return $digits ?? '';
    }
}
