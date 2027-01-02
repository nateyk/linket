<?php

namespace Tests\Feature;

use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use App\TelegramAccess\Models\TelegramAccessGrant;
use App\TelegramAccess\TelegramAccessGrantService;
use Carbon\CarbonImmutable;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use DomainException;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class TelegramAccessGrantTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function testPaidGrantUsesOriginalTermsAndDoesNotExtendOnRetry(): void
    {
        [$order, $chatId, $buyer] = $this->fixture();
        $service = app(TelegramAccessGrantService::class);
        $grant = $service->snapshotForOrder($order->id);
        $this->assertNull($grant->starts_at);
        $paidAt = CarbonImmutable::parse('2026-12-01T12:00:00Z');
        $this->assertFalse($this->hasAccess($buyer, $chatId, $paidAt));

        DB::table('telegram_access_offers')->where('digital_product_id', $order->digital_product_id)
            ->update(['duration_days' => 90]);
        $this->assertSame($grant->id, $service->snapshotForOrder($order->id)->id);

        $order->update(['status' => 'paid', 'paid_at' => $paidAt]);
        $grant = $service->activateForOrder($order->id);
        $this->assertSame(30, $grant->duration_days);
        $this->assertTrue($grant->starts_at->equalTo($paidAt));
        $this->assertTrue($grant->expires_at->equalTo($paidAt->addDays(30)));
        $this->assertTrue($service->activateForOrder($order->id)->expires_at->equalTo($grant->expires_at));
        $this->assertSame(1, TelegramAccessGrant::query()->where('storefront_order_id', $order->id)->count());
        $this->assertTrue($this->hasAccess($buyer, $chatId, $paidAt->addDays(29)));
        $this->assertFalse($this->hasAccess($buyer, $chatId, $paidAt->addDays(30)));
        $this->assertFalse($this->hasAccess($this->user(), $chatId, $paidAt));
        $this->assertFalse($this->hasAccess($buyer, $chatId + 999, $paidAt));
    }

    public function testPendingOrderCannotActivate(): void
    {
        [$order] = $this->fixture();
        $service = app(TelegramAccessGrantService::class);
        $service->snapshotForOrder($order->id);
        $this->expectException(DomainException::class);
        $service->activateForOrder($order->id);
    }

    public function testLateSnapshotOfPaidOrderIsRejected(): void
    {
        [$order] = $this->fixture();
        $order->update(['status' => 'paid', 'paid_at' => now()]);
        $this->expectException(DomainException::class);
        app(TelegramAccessGrantService::class)->snapshotForOrder($order->id);
    }

    public function testDisconnectedChatCannotCreatePurchaseSnapshot(): void
    {
        [$order, $chatId] = $this->fixture();
        DB::table('telegram_access_chats')->where('id', $chatId)->update(['disconnected_at' => now()]);
        $this->expectException(DomainException::class);
        app(TelegramAccessGrantService::class)->snapshotForOrder($order->id);
    }

    public function testOfferFromAnotherWorkspaceCannotCreatePurchaseSnapshot(): void
    {
        [$order, $chatId] = $this->fixture();
        $other = (new CreateWorkspace())->createPersonalWorkspace($this->user());
        DB::table('telegram_access_chats')->where('id', $chatId)->update(['workspace_id' => $other->id]);
        $this->expectException(DomainException::class);
        app(TelegramAccessGrantService::class)->snapshotForOrder($order->id);
    }

    public function testRefundRevokesOnlyItsOwnGrantAndRetriesDoNotRestoreIt(): void
    {
        [$order, $chatId, $buyer] = $this->fixture(duration: 0);
        $service = app(TelegramAccessGrantService::class);
        $service->snapshotForOrder($order->id);
        $at = CarbonImmutable::parse('2026-12-01T12:00:00Z');
        $order->update(['status' => 'paid', 'paid_at' => $at]);
        $first = $service->activateForOrder($order->id);
        $this->assertNull($first->expires_at);

        $second = $order->replicate();
        $second->forceFill(['uuid' => (string) Str::uuid(), 'status' => 'pending_payment', 'paid_at' => null])->save();
        $service->snapshotForOrder($second->id);
        $second->update(['status' => 'paid', 'paid_at' => $at]);
        $service->activateForOrder($second->id);

        $order->update(['status' => 'refunded']);
        $service->revokeRefundedOrder($order->id);
        $revokedAt = $first->refresh()->revoked_at;
        $this->assertNotNull($revokedAt);
        $service->revokeRefundedOrder($order->id);
        $this->assertTrue($first->refresh()->revoked_at->equalTo($revokedAt));
        $this->assertTrue($this->hasAccess($buyer, $chatId, $at->addYear()));

        $second->update(['status' => 'refunded']);
        // Canonical payment state denies access even before revocation runs.
        $this->assertFalse($this->hasAccess($buyer, $chatId, $at->addYear()));
        $service->revokeRefundedOrder($second->id);
        $order->update(['status' => 'paid']);
        $this->assertNotNull($service->activateForOrder($order->id)->revoked_at);
        $this->assertFalse($this->hasAccess($buyer, $chatId, $at->addYear()));
    }

    public function testUnverifiedOrUnclaimedBuyerCannotUsePaidGrant(): void
    {
        [$order, $chatId, $buyer] = $this->fixture();
        $service = app(TelegramAccessGrantService::class);
        $service->snapshotForOrder($order->id);
        $at = CarbonImmutable::parse('2026-12-01T12:00:00Z');
        $order->update(['status' => 'paid', 'paid_at' => $at, 'buyer_user_id' => null]);
        $service->activateForOrder($order->id);
        $this->assertFalse($this->hasAccess($buyer, $chatId, $at));
        $order->update(['buyer_user_id' => $buyer->id]);
        $buyer->forceFill(['email_verified_at' => null])->save();
        $this->assertFalse($this->hasAccess($buyer, $chatId, $at));
        $buyer->forceFill(['email_verified_at' => now()])->save();
        $this->assertTrue($this->hasAccess($buyer, $chatId, $at));
    }

    #[DataProvider('invalidSnapshotCases')]
    public function testInvalidSnapshotIsRejected(string $target, array $changes): void
    {
        [$order, $chatId, $buyer] = $this->fixture();
        match ($target) {
            'order' => $order->update($changes),
            'creator' => $order->update(['creator_id' => $buyer->id]),
            'product' => DigitalProduct::query()->whereKey($order->digital_product_id)->update($changes),
            'chat' => DB::table('telegram_access_chats')->where('id', $chatId)->update($changes),
            'offer' => DB::table('telegram_access_offers')->where('digital_product_id', $order->digital_product_id)->update($changes),
            'missing_offer' => DB::table('telegram_access_offers')->where('digital_product_id', $order->digital_product_id)->delete(),
        };

        $this->expectException(DomainException::class);
        app(TelegramAccessGrantService::class)->snapshotForOrder($order->id);
    }

    public static function invalidSnapshotCases(): array
    {
        return [
            'free order' => ['order', ['gross_amount_cents' => 0]],
            'wrong creator' => ['creator', []],
            'stale price' => ['product', ['price_cents' => 40000]],
            'stale currency' => ['product', ['currency' => 'USD']],
            'wrong type' => ['product', ['type' => 'digital']],
            'unapproved offer' => ['product', ['status' => 'draft']],
            'unverified chat' => ['chat', ['verified_at' => null]],
            'unsupported chat' => ['chat', ['chat_type' => 'private']],
            'positive chat id' => ['chat', ['telegram_chat_id' => 12345]],
            'unsupported duration' => ['offer', ['duration_days' => 2]],
            'missing offer' => ['missing_offer', []],
        ];
    }

    #[DataProvider('invalidActivationCases')]
    public function testInvalidPaidOrderCannotActivate(array $changes): void
    {
        [$order] = $this->fixture();
        $service = app(TelegramAccessGrantService::class);
        $service->snapshotForOrder($order->id);
        $order->update(['status' => 'paid', 'paid_at' => now(), ...$changes]);
        $this->expectException(DomainException::class);
        $service->activateForOrder($order->id);
    }

    public static function invalidActivationCases(): array
    {
        return [
            'missing verified payment time' => [['paid_at' => null]],
            'zero purchase amount' => [['gross_amount_cents' => 0]],
        ];
    }

    public function testUnpaidOrderCannotBeRevokedAsRefunded(): void
    {
        [$order] = $this->fixture();
        $service = app(TelegramAccessGrantService::class);
        $service->snapshotForOrder($order->id);
        $this->expectException(DomainException::class);
        $service->revokeRefundedOrder($order->id);
    }

    private function hasAccess(User $buyer, int $chatId, CarbonImmutable $at): bool
    {
        return TelegramAccessGrant::query()->activeForBuyerInChat($buyer->id, $chatId, $at)->exists();
    }

    private function fixture(int $duration = 30): array
    {
        $creator = $this->user();
        $buyer = $this->user();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        ActiveWorkspace::clearCache();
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
            'telegram_chat_id' => -1001234567890,
            'chat_type' => 'channel',
            'verified_at' => now(),
        ]);
        DB::table('telegram_access_offers')->insert([
            'digital_product_id' => $product->id,
            'telegram_access_chat_id' => $chatId,
            'duration_days' => $duration,
        ]);
        $order = StorefrontOrder::query()->create([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'creator_id' => $creator->id,
            'buyer_user_id' => $buyer->id,
            'buyer_email' => $buyer->email,
            'currency' => 'ETB',
            'gross_amount_cents' => 30000,
            'commission_bps' => 500,
            'platform_fee_cents' => 1500,
            'creator_earnings_cents' => 28500,
            'status' => 'pending_payment',
        ]);

        return [$order, $chatId, $buyer];
    }

    private function user(): User
    {
        $token = Str::lower(Str::random(12));

        return User::query()->forceCreate([
            'name' => 'Synthetic ' . $token,
            'username' => $token,
            'email' => $token . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
    }
}
