<?php

namespace Tests\Feature;

use App\Storefront\Models\DigitalProduct;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Concerns\BuildsTelegramCommerceFixtures;
use Tests\TestCase;

class TelegramPublicOfferVisibilityTest extends TestCase
{
    use BuildsTelegramCommerceFixtures;
    use DatabaseTransactions;

    public function testAllLaunchGatesAndCurrentRecordedChatAreRequiredForListing(): void
    {
        [$product, , $chat] = $this->telegramOffer();
        DB::table('telegram_access_chats')->where('id', $chat)->update(['telegram_owner_user_id' => 1200]);
        $listed = fn () => DigitalProduct::query()->publiclyListed()->whereKey($product->id)->exists();
        $this->assertFalse($listed());
        foreach (['commerce_enabled', 'ui_enabled', 'membership_enabled', 'webhook_enabled', 'recovery_enabled'] as $flag) {
            config()->set('telegram-access.' . $flag, true);
        }
        $this->assertFalse($listed());
        config()->set('telegram-access.public_listing_enabled', true);
        $this->assertTrue($listed());
        DB::table('telegram_access_chats')->where('id', $chat)->update(['disconnected_at' => now()]);
        $this->assertFalse($listed());
        DB::table('telegram_access_chats')->where('id', $chat)->update(['disconnected_at' => null]);
        $product->update(['status' => 'archived']);
        $this->assertFalse($listed());
    }
}
