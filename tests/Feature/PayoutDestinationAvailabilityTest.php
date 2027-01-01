<?php

namespace Tests\Feature;

use App\Storefront\ChapaPayoutService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\Feature\Concerns\BuildsPayoutFixtures;
use Tests\TestCase;

class PayoutDestinationAvailabilityTest extends TestCase
{
    use BuildsPayoutFixtures;
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Notification::fake();
        // Payouts are gated by the storefront currency + hold days config.
        config()->set('store.payout_hold_days', 0);
        config()->set('storefront.currency', 'ETB');
    }

    public function testUnavailableDestinationDoesNotPreventWithdrawalUsingAnotherApprovedAccount(): void
    {
        $creator = $this->createVerifiedCreator();
        $workspaceId = $creator->workspaces()->first()->id;
        $this->creditSale($creator, 10000);
        $bank = $this->createPayoutMethod($creator);
        $wallet = $this->createPayoutMethod($creator);
        $wallet->update(['bank_code' => 'telebirr']);
        $bank->update(['is_default' => true]);
        $this->mock(ChapaPayoutService::class)->shouldReceive('availableBankOptions')
            ->twice()->andReturn([['code' => 'telebirr']]);

        $this->stateful()->actingAs($creator);
        $this->postJson('/api/v1/items/payout-requests', [
            'amount_cents' => 1000, 'payout_method_id' => $bank->id,
        ])->assertUnprocessable()->assertJsonValidationErrorFor('withdrawal_method');
        $this->assertDatabaseMissing('payout_requests', ['creator_id' => $creator->id]);
        $this->postJson('/api/v1/items/payout-requests', [
            'amount_cents' => 1000, 'payout_method_id' => $wallet->id,
        ])->assertCreated()->assertJsonPath('data.status', 'requested');
        $this->assertDatabaseHas('payout_requests', [
            'creator_id' => $creator->id,
            'digital_product_payout_method_id' => $wallet->id,
            'bank_code_snapshot' => 'telebirr',
            'amount_cents' => 1000,
        ]);
    }

    public function testUnknownBankAvailabilityDoesNotReserveFunds(): void
    {
        $creator = $this->createVerifiedCreator();
        $workspaceId = $creator->workspaces()->first()->id;
        $this->creditSale($creator, 10000);
        $account = $this->createPayoutMethod($creator);
        $this->mock(ChapaPayoutService::class)->shouldReceive('availableBankOptions')
            ->once()->andThrow(new \App\Payments\Chapa\Exceptions\ChapaBankCatalogException('provider_unavailable'));

        $this->stateful()->actingAs($creator);
        $this->postJson('/api/v1/items/payout-requests', [
            'amount_cents' => 1000, 'payout_method_id' => $account->id,
        ])->assertUnprocessable()->assertJsonValidationErrorFor('withdrawal_method');
        $this->assertDatabaseMissing('payout_requests', ['creator_id' => $creator->id]);
    }

    public function testDisabledAccountCannotReserveFundsEvenIfCatalogWouldOfferIt(): void
    {
        $creator = $this->createVerifiedCreator();
        $workspaceId = $creator->workspaces()->first()->id;
        $this->creditSale($creator, 10000);
        $account = $this->createPayoutMethod($creator);
        settings()->save(['marketplace.payout_bank.cbe.enabled' => 0]);
        $this->mock(ChapaPayoutService::class)->shouldReceive('availableBankOptions')->never();

        $this->stateful()->actingAs($creator);
        $this->postJson('/api/v1/items/payout-requests', [
            'amount_cents' => 1000, 'payout_method_id' => $account->id,
        ])->assertUnprocessable()->assertJsonValidationErrorFor('withdrawal_method');
        $this->assertDatabaseMissing('payout_requests', ['creator_id' => $creator->id]);
    }

    public function testUnsupportedLegacyAccountCannotRequestWithdrawal(): void
    {
        $creator = $this->createVerifiedCreator();
        $this->creditSale($creator, 10000);
        $account = $this->createPayoutMethod($creator);
        $account->update(['bank_code' => 'legacy']);
        $this->mock(ChapaPayoutService::class)->shouldReceive('availableBankOptions')->never();

        $this->stateful()->actingAs($creator);
        $this->postJson('/api/v1/items/payout-requests', [
            'amount_cents' => 1000, 'payout_method_id' => $account->id,
        ])->assertUnprocessable()->assertJsonValidationErrorFor('withdrawal_method');
        $this->assertDatabaseMissing('payout_requests', ['creator_id' => $creator->id]);
    }

    public function testAccountChangedDuringCatalogReadCannotReserveFunds(): void
    {
        $creator = $this->createVerifiedCreator();
        $workspaceId = $creator->workspaces()->first()->id;
        $this->creditSale($creator, 10000);
        $account = $this->createPayoutMethod($creator);
        $this->mock(ChapaPayoutService::class)->shouldReceive('availableBankOptions')
            ->once()->andReturnUsing(function () use ($account): array {
                $account->update(['destination' => '9876543210']);

                return [['code' => 'cbe']];
            });

        $this->stateful()->actingAs($creator);
        $this->postJson('/api/v1/items/payout-requests', [
            'amount_cents' => 1000, 'payout_method_id' => $account->id,
        ])->assertUnprocessable()->assertJsonValidationErrorFor('withdrawal_method');
        $this->assertDatabaseMissing('payout_requests', ['creator_id' => $creator->id]);
    }
}
