<?php

namespace Tests\Feature;

use App\Models\User;
use App\Storefront\Models\DigitalProductWithdrawalMethod;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SellerReceivingBanksTest extends TestCase
{
    use DatabaseTransactions;

    public function testSellerCanAddOnlyConfiguredActivePayoutBanks(): void
    {
        Cache::flush();
        config(['services.chapa.secret' => 'platform-secret']);
        Http::fake([
            'https://api.chapa.co/v1/banks' => Http::response([
                'status' => 'success',
                'data' => [
                    ['id' => 946, 'slug' => 'cbe_bank', 'name' => 'Commercial Bank of Ethiopia', 'active' => 1, 'is_active' => 1, 'currency' => 'ETB'],
                    ['id' => 855, 'slug' => 'telebirr', 'name' => 'Telebirr', 'active' => 1, 'is_active' => 1, 'currency' => 'ETB'],
                    ['id' => 347, 'slug' => 'boa', 'name' => 'Bank of Abyssinia', 'active' => 1, 'is_active' => 1, 'currency' => 'ETB'],
                    ['id' => 656, 'slug' => 'awash_bank', 'name' => 'Awash Bank', 'active' => 1, 'is_active' => 1, 'currency' => 'ETB'],
                    ['id' => 266, 'slug' => 'mpesa', 'name' => 'M-Pesa', 'active' => 1, 'is_active' => 1, 'currency' => 'ETB'],
                ],
            ]),
        ]);

        DigitalProductWithdrawalMethod::query()->whereIn('code', ['telebirr', 'bank_transfer'])->update(['is_active' => true]);
        DigitalProductWithdrawalMethod::query()->where('code', 'mpesa')->update(['is_active' => false]);
        settings()->save([
            'marketplace.payout_bank.cbe.enabled' => 1,
            'marketplace.payout_bank.boa.enabled' => 1,
            'marketplace.payout_bank.awash.enabled' => 0,
        ]);

        $creator = User::factory()->create();
        $this->withSession(['_token' => 'banks'])->withHeader('Referer', config('app.url'))->withHeader('X-CSRF-TOKEN', 'banks')
            ->actingAs($creator);

        $codes = collect($this->getJson('/api/v1/items/payout-banks')->assertOk()->json('data'))->pluck('code')->all();
        $this->assertEqualsCanonicalizing(['cbe', 'telebirr', 'boa'], $codes);

        foreach (['telebirr' => '0912345678', 'cbe' => '1000123456789', 'boa' => '1000290172'] as $bank => $account) {
            $this->postJson('/api/v1/items/payout-methods', [
                'bank_code' => $bank,
                'destination' => $account,
                'account_holder' => 'Test Recipient',
            ])->assertCreated();
        }

        $this->postJson('/api/v1/items/payout-methods', [
            'bank_code' => 'mpesa',
            'destination' => '0712345678',
            'account_holder' => 'Test Recipient',
        ])->assertUnprocessable();

        $this->postJson('/api/v1/items/payout-methods', [
            'bank_code' => 'awash',
            'destination' => '1000290172',
            'account_holder' => 'Test Recipient',
        ])->assertUnprocessable();
    }
}
