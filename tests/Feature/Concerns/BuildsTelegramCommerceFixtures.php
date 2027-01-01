<?php

namespace Tests\Feature\Concerns;

use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use App\TelegramAccess\TelegramAccessGrantService;
use Common\Files\FileEntry;
use Common\Workspaces\Actions\CreateWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

trait BuildsTelegramCommerceFixtures
{
    private function telegramOffer(): array
    {
        $creator = User::factory()->create();
        $buyer = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $creator->workspaces()->first() ?? (new CreateWorkspace())->createPersonalWorkspace($creator);
        $product = DigitalProduct::query()->create([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Synthetic Telegram access',
            'price_cents' => 30000,
            'currency' => 'ETB',
            'status' => 'approved',
            'type' => TelegramAccessGrantService::PRODUCT_TYPE,
        ]);
        $chatId = DB::table('telegram_access_chats')->insertGetId([
            'workspace_id' => $workspace->id,
            'telegram_chat_id' => -1009876543210,
            'chat_type' => 'channel',
            'verified_at' => now(),
        ]);
        DB::table('telegram_access_offers')->insert([
            'digital_product_id' => $product->id,
            'telegram_access_chat_id' => $chatId,
            'duration_days' => 30,
        ]);

        return [$product, $buyer, $chatId];
    }

    private function addUnrelatedFile(DigitalProduct $product): void
    {
        $file = FileEntry::query()->create([
            'name' => 'fixture.pdf',
            'file_name' => 'fixture-' . Str::random(8) . '.pdf',
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'file_size' => 1024,
            'type' => 'file',
            'public' => 0,
            'user_id' => (string) $product->user_id,
            'disk_prefix' => 'uploads',
            'workspace_id' => $product->workspace_id,
        ]);
        $product->files()->attach($file->id);
    }

    private function syntheticPlatformOrder(DigitalProduct $product, User $buyer): StorefrontOrder
    {
        return StorefrontOrder::query()->create([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'creator_id' => $product->user_id,
            'buyer_user_id' => $buyer->id,
            'buyer_email' => $buyer->email,
            'collection_owner' => StorefrontOrder::COLLECTION_OWNER_PLATFORM_CHAPA,
            'payment_gateway' => 'chapa',
            'currency' => 'ETB',
            'gross_amount_cents' => $product->price_cents,
            'commission_bps' => 500,
            'platform_fee_cents' => 1500,
            'creator_earnings_cents' => 28500,
            'status' => 'pending_payment',
        ]);
    }
}
