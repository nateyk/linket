<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Notifications\CreatorFinanceNotifications;
use App\Storefront\Services\ChapaV1TransferVerificationGuard;
use PHPUnit\Framework\Attributes\TestWith;
use RuntimeException;
use Tests\TestCase;

final class ChapaPayoutSettlementIdentityTest extends TestCase
{
    private function intent(string $method = 'bank_transfer'): StorefrontPayoutIntent
    {
        return new StorefrontPayoutIntent([
            'merchant_reference' => 'lk-po-identity-01',
            'chapa_reference' => 'CT-identity-01',
            'amount_cents' => 100,
            'currency' => 'ETB',
            'withdrawal_code' => $method,
            'destination_snapshot' => '0911223344',
            'merchant_mode' => 'test',
        ]);
    }

    private function response(array $changes = [], string $mode = 'test'): array
    {
        return [
            'status' => 'success',
            CreatorFinanceNotifications::MODE_FIELD => $mode,
            'data' => [
                'status' => 'success',
                'tx_ref' => 'lk-po-identity-01',
                'chapa_transfer_id' => 'CT-identity-01',
                'amount' => '1.00',
                'currency' => 'ETB',
                'account_number' => '0911223344',
                'mode' => 'test',
                ...$changes,
            ],
        ];
    }

    #[TestWith([['tx_ref' => 'wrong-reference']])]
    #[TestWith([['merchant_reference' => 'wrong-reference']])]
    #[TestWith([['chapa_transfer_id' => 'CT-wrong']])]
    #[TestWith([['mode' => 'live']])]
    #[TestWith([['account_number' => '251911223344']])]
    public function testContradictorySettlementEvidenceFailsClosed(array $changes): void
    {
        $this->expectException(RuntimeException::class);
        app(ChapaV1TransferVerificationGuard::class)->status($this->intent(), $this->response($changes));
    }

    public function testWrongAuthenticatedProfileIsRejected(): void
    {
        $this->expectException(RuntimeException::class);
        app(ChapaV1TransferVerificationGuard::class)->status($this->intent(), $this->response([], 'live'));
    }

    public function testBoundBankAndNormalizedWalletRecipientsAreAccepted(): void
    {
        $guard = app(ChapaV1TransferVerificationGuard::class);
        $this->assertSame('success', $guard->status($this->intent(), $this->response()));
        foreach (['telebirr', 'mpesa', 'cbebirr', 'yaya'] as $method) {
            $this->assertSame('success', $guard->status(
                $this->intent($method),
                $this->response(['account_number' => '251911223344']),
            ));
        }
    }
}
