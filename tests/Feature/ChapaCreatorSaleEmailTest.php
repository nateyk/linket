<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use App\Notifications\NotificationOutboxMessage;
use App\Payments\Chapa\LinketChapaManager;
use App\Storefront\Jobs\SendStorefrontReceipt;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Models\StorefrontPaymentAttempt;
use App\Storefront\Notifications\ChapaCreatorSaleNotification;
use App\Storefront\Services\StorefrontPaymentVerificationService;
use App\Storefront\StorefrontWebhookHandler;
use Common\Files\FileEntry;
use Illuminate\Contracts\Broadcasting\Broadcaster;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\Test;
use RuntimeException;
use Tests\TestCase;

class ChapaCreatorSaleEmailTest extends TestCase
{
    use DatabaseTransactions;

    #[Test]
    public function paid_chapa_order_notifies_the_creator(): void
    {
        Notification::fake();
        Bus::fake([SendStorefrontReceipt::class]);

        $creator = User::factory()->create();
        $order = $this->pendingOrder($creator);

        app(StorefrontWebhookHandler::class)->fulfill($order, 'buyer@example.test', [
            'payment_gateway' => 'chapa',
            'chapa_tx_ref' => 'lk-sale-1',
        ]);

        Notification::assertSentTo($creator, ChapaCreatorSaleNotification::class);
    }

    #[Test]
    public function non_chapa_order_does_not_notify_the_creator(): void
    {
        Notification::fake();
        Bus::fake([SendStorefrontReceipt::class]);

        $creator = User::factory()->create();
        $order = $this->pendingOrder($creator);

        app(StorefrontWebhookHandler::class)->fulfill($order, 'buyer@example.test');

        Notification::assertNotSentTo($creator, ChapaCreatorSaleNotification::class);
    }

    #[Test]
    public function verified_test_sale_stores_one_owner_only_inbox_entry(): void
    {
        Notification::fake();
        Bus::fake([SendStorefrontReceipt::class]);
        config()->set('broadcasting.default', 'pusher');
        $creator = User::factory()->create();
        $otherCreator = User::factory()->create();
        $order = $this->pendingOrder($creator);
        $reference = 'lk-sale-test-01';
        StorefrontPaymentAttempt::query()->create([
            'order_id' => $order->id,
            'merchant_reference' => $reference,
            'idempotency_key' => (string) Str::uuid(),
            'amount_cents' => 1000,
            'currency' => 'ETB',
            'status' => StorefrontPaymentAttempt::STATUS_PENDING,
        ]);
        $manager = $this->mock(LinketChapaManager::class);
        $manager->shouldReceive('platformSecret')->twice()->andReturn('CHASECK_TEST-test-fixture');
        $providerData = ['status' => 'success', 'tx_ref' => $reference, 'amount' => '10.00', 'currency' => 'ETB'];
        Http::fake([
            'https://api.chapa.co/v1/transaction/verify/*' => Http::sequence()
                ->push(['status' => 'success', 'data' => [...$providerData, 'amount' => '9.99']])
                ->push(['status' => 'success', 'data' => $providerData]),
        ]);

        $service = app(StorefrontPaymentVerificationService::class);
        try {
            $service->verifyAndFulfill($reference);
            $this->fail('A mismatched amount must be rejected.');
        } catch (RuntimeException $exception) {
            $this->assertStringContainsString('Payment verification mismatch', $exception->getMessage());
        }
        $this->assertDatabaseMissing('notification_outbox', [
            'event_type' => NotificationEventType::ChapaSaleVerified->value,
            'aggregate_id' => $order->id,
        ]);
        $service->verifyAndFulfill($reference);
        $service->verifyAndFulfill($reference);
        Http::assertSentCount(2);
        Notification::assertNotSentTo($creator, ChapaCreatorSaleNotification::class);

        $message = NotificationOutboxMessage::query()
            ->where('event_type', NotificationEventType::ChapaSaleVerified)
            ->where('aggregate_id', $order->id)
            ->sole();
        $this->assertSame('test', $message->financial_details['mode']);
        $broadcaster = \Mockery::mock(Broadcaster::class);
        $broadcaster->shouldReceive('broadcast')->once()->withArgs(
            fn ($channels, $event, $payload) => $channels[0]->name === 'private-'.$creator->receivesBroadcastNotificationsOn()
                && $payload['id'] === $message->id,
        );
        Broadcast::shouldReceive('connection')->once()->andReturn($broadcaster);
        $this->assertSame(0, app(NotificationOutbox::class)->drain());
        $this->assertSame(0, app(NotificationOutbox::class)->drain());
        $notification = $creator->notifications()->findOrFail($message->id);
        $this->assertStringContainsString('Test · no real funds', $notification->data['lines'][0]['content']);
        $this->assertStringContainsString('Creator earnings 9.50 ETB', $notification->data['lines'][1]['content']);
        $this->assertSame('/dashboard/orders?search='.$order->uuid, $notification->data['mainAction']['action']);
        $this->assertFalse($otherCreator->notifications()->whereKey($message->id)->exists());
    }

    private function pendingOrder(User $creator): StorefrontOrder
    {
        $workspace = $creator->workspaces()->first()
            ?? \Common\Workspaces\Models\Workspace::factory()->create(['owner_id' => $creator->id]);
        $product = DigitalProduct::query()->create([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Creator toolkit',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'status' => 'approved',
        ]);
        $file = FileEntry::query()->create([
            'name' => 'toolkit.pdf',
            'file_name' => 'toolkit-'.Str::lower(Str::random(6)).'.pdf',
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'file_size' => 1024,
            'type' => 'file',
            'public' => 1,
            'user_id' => (string) $creator->id,
            'disk_prefix' => 'uploads',
            'workspace_id' => $workspace->id,
        ]);
        $product->files()->attach($file->id);

        return StorefrontOrder::query()->create([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'creator_id' => $creator->id,
            'buyer_email' => 'buyer@example.test',
            'buyer_name' => 'Buyer',
            'currency' => 'ETB',
            'gross_amount_cents' => 1000,
            'commission_bps' => 500,
            'platform_fee_percent' => 5,
            'platform_fee_cents' => 50,
            'creator_earnings_cents' => 950,
            'status' => 'pending',
        ]);
    }
}
