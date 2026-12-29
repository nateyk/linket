<?php

use App\Courses\Models\Course;
use App\Models\User;
use App\Storefront\Jobs\SendDigitalProductOrderRecoveryLink;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\DigitalProductOrderRecovery;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\OrderRecoveryService;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;

uses(DatabaseTransactions::class);

beforeEach(function () {
    config()->set('app.url', 'http://localhost');
    config()->set('sanctum.stateful', ['localhost']);
    $this->withCredentials()->withHeader('Referer', 'http://localhost');
});
afterEach(fn () => ActiveWorkspace::clearCache());

function accountPurchasesBuyer(string $email, bool $verified = true): User
{
    return User::query()->forceCreate([
        'name' => 'Purchase buyer',
        'username' => 'buyer-'.Str::random(12),
        'email' => $email,
        'password' => bcrypt('password'),
        'email_verified_at' => $verified ? now() : null,
    ]);
}

function accountPurchasesOrder(string $email, bool $isCourse = false): StorefrontOrder
{
    $creator = accountPurchasesBuyer(Str::random(10).'@example.test');
    $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
    $price = $isCourse ? 4900 : 2500;
    $product = DigitalProduct::query()->create([
        'workspace_id' => $workspace->id,
        'user_id' => $creator->id,
        'title' => $isCourse ? 'Purchased course' : 'Customer guide',
        'price_cents' => $price,
        'currency' => 'ETB',
        'status' => 'approved',
        'type' => $isCourse ? 'course' : 'digital',
    ]);

    if ($isCourse) {
        Course::query()->create([
            'digital_product_id' => $product->id,
            'instructor_user_id' => $creator->id,
            'published_at' => now(),
        ]);
    }

    return StorefrontOrder::query()->create([
        'uuid' => (string) Str::uuid(),
        'digital_product_id' => $product->id,
        'creator_id' => $creator->id,
        'buyer_email' => $email,
        'currency' => 'ETB',
        'gross_amount_cents' => $price,
        'commission_bps' => 1000,
        'platform_fee_cents' => intdiv($price, 10),
        'creator_earnings_cents' => $price - intdiv($price, 10),
        'status' => 'paid',
        'paid_at' => now(),
    ])->fresh('product.course');
}

function accountPurchasesRecoveryCookie(string $email): string
{
    $sessionToken = Str::random(80);
    $recovery = DigitalProductOrderRecovery::query()->create([
        'uuid' => (string) Str::uuid(),
        'email' => $email,
        'email_hash' => hash('sha256', $email),
        'token_hash' => hash('sha256', Str::random(20)),
        'expires_at' => now()->subMinute(),
        'redeemed_at' => now(),
        'session_token_hash' => hash('sha256', $sessionToken),
        'session_expires_at' => now()->addDays(30),
    ]);

    return "{$recovery->uuid}.{$sessionToken}";
}

test('verified account opens historical orders and courses without purchase otp', function () {
    settings()->save(['require_email_confirmation' => true]);
    Queue::fake();
    $email = 'account-purchases-'.Str::random(8).'@example.test';
    $buyer = accountPurchasesBuyer($email);
    $order = accountPurchasesOrder(strtoupper($email));
    $course = accountPurchasesOrder($email, isCourse: true);
    $other = accountPurchasesOrder('unrelated-'.Str::random(8).'@example.test');

    $this->actingAs($buyer, 'web')
        ->getJson('/api/v1/account/purchases/library')
        ->assertOk()
        ->assertJsonFragment(['id' => $order->uuid])
        ->assertJsonFragment(['id' => $course->uuid])
        ->assertJsonFragment(['course_id' => $course->product->course->id])
        ->assertJsonMissing(['id' => $other->uuid]);

    $this->assertSame($buyer->id, $order->fresh()->buyer_user_id);
    $this->assertSame($buyer->id, $course->fresh()->buyer_user_id);
    Queue::assertNotPushed(SendDigitalProductOrderRecoveryLink::class);
    $this->assertDatabaseMissing('digital_product_order_recoveries', ['email_hash' => hash('sha256', strtolower($email))]);
});

test('account library rejects guest and unverified account', function () {
    $this->getJson('/api/v1/account/purchases/library')->assertUnauthorized();
    $buyer = accountPurchasesBuyer('unverified-'.Str::random(8).'@example.test', false);
    $this->actingAs($buyer, 'web')->getJson('/api/v1/account/purchases/library')->assertForbidden();
});

test('account ownership does not transfer when email changes', function () {
    settings()->save(['require_email_confirmation' => true]);
    $email = 'former-email-'.Str::random(8).'@example.test';
    $buyer = accountPurchasesBuyer($email);
    $order = accountPurchasesOrder($email);
    $order->update(['buyer_user_id' => $buyer->id]);
    $buyer->update(['email' => 'replacement-'.Str::random(8).'@example.test', 'email_verified_at' => now()]);
    accountPurchasesBuyer($email);

    $this->actingAs($buyer, 'web')
        ->getJson('/api/v1/account/purchases/library')->assertOk()->assertJsonFragment(['id' => $order->uuid]);
    $this->assertSame($buyer->id, $order->fresh()->buyer_user_id);
});

test('another account cannot use historical email or recovery cookie to access owned purchase', function () {
    settings()->save(['require_email_confirmation' => true]);
    $email = 'recycled-email-'.Str::random(8).'@example.test';
    $owner = accountPurchasesBuyer('replacement-'.Str::random(8).'@example.test');
    $order = accountPurchasesOrder($email);
    $order->update(['buyer_user_id' => $owner->id]);
    $other = accountPurchasesBuyer($email);
    $unassigned = accountPurchasesOrder($email);
    $session = accountPurchasesRecoveryCookie($email);

    $this->actingAs($other, 'web')->withUnencryptedCookies([OrderRecoveryService::COOKIE => $session])
        ->getJson('/api/v1/account/purchases/library')->assertOk()->assertJsonMissing(['id' => $order->uuid]);
    $this->get(route('account.purchases.receipt', ['order' => $order->uuid], absolute: false))->assertNotFound();
    $this->postJson('/api/v1/account/purchases/'.$order->uuid.'/resend-receipt')->assertNotFound();
    $this->getJson('/api/v1/public/my-portal/purchases')->assertOk()->assertJsonMissing(['id' => $order->uuid]);
    $this->assertSame($owner->id, $order->fresh()->buyer_user_id);
    $this->assertNull($unassigned->fresh()->buyer_user_id);
});

test('native sanctum token can read only its account purchases', function () {
    $buyer = accountPurchasesBuyer('mobile-buyer-'.Str::random(8).'@example.test');
    $order = accountPurchasesOrder($buyer->email);
    $order->update(['buyer_user_id' => $buyer->id]);
    $other = accountPurchasesOrder('not-mobile-buyer-'.Str::random(8).'@example.test');
    $token = $buyer->createToken('Synthetic native purchases test')->plainTextToken;

    $this->flushHeaders()->withToken($token)->getJson('/api/v1/account/purchases/library')
        ->assertOk()->assertJsonFragment(['id' => $order->uuid])->assertJsonMissing(['id' => $other->uuid]);
});

test('account orders show pending status but do not provide paid access', function () {
    $buyer = accountPurchasesBuyer('status-'.Str::random(8).'@example.test');
    $order = accountPurchasesOrder($buyer->email);
    $order->update(['buyer_user_id' => $buyer->id, 'status' => 'pending_payment', 'paid_at' => null]);

    $this->actingAs($buyer, 'web')->getJson('/api/v1/account/purchases/library')
        ->assertOk()->assertJsonPath('orders.0.status', 'pending')
        ->assertJsonPath('orders.0.receipt_url', null)
        ->assertJsonPath('orders.0.downloads', []);
    $this->get(route('account.purchases.receipt', ['order' => $order->uuid], absolute: false))->assertNotFound();
});

test('verified buyer with no workspace or orders receives true empty library', function () {
    $buyer = accountPurchasesBuyer('empty-'.Str::random(8).'@example.test');
    $this->actingAs($buyer, 'web')->getJson('/api/v1/account/purchases/library')
        ->assertOk()->assertJsonPath('orders', [])->assertJsonPath('courses', []);
});

test('disabled email confirmation does not claim unlinked historical order', function () {
    settings()->save(['require_email_confirmation' => false]);
    $buyer = accountPurchasesBuyer('confirmation-disabled-'.Str::random(8).'@example.test');
    $order = accountPurchasesOrder($buyer->email);

    $this->actingAs($buyer, 'web')->getJson('/api/v1/account/purchases/library')
        ->assertOk()->assertJsonMissing(['id' => $order->uuid]);
    $this->assertNull($order->fresh()->buyer_user_id);
});

test('verified account can download and resend its receipt and submit review', function () {
    settings()->save(['storefront.reviews_enabled' => true]);
    Queue::fake();
    $buyer = accountPurchasesBuyer('owned-receipt-'.Str::random(8).'@example.test');
    $order = accountPurchasesOrder($buyer->email);
    $order->update(['buyer_user_id' => $buyer->id]);

    $this->actingAs($buyer, 'web');
    $this->get(route('account.purchases.receipt', ['order' => $order->uuid], absolute: false))
        ->assertOk()->assertHeader('Content-Type', 'application/pdf');
    $this->get(route('myportal.purchase.receipt', ['order' => $order->uuid], absolute: false))
        ->assertOk()->assertHeader('Content-Type', 'application/pdf');
    $this->postJson('/api/v1/account/purchases/'.$order->uuid.'/resend-receipt')
        ->assertOk();
    Queue::assertPushed(\App\Storefront\Jobs\SendStorefrontReceipt::class);
    $this->assertDatabaseHas('digital_product_order_recovery_deliveries', [
        'storefront_order_id' => $order->id,
        'digital_product_order_recovery_id' => null,
        'event' => 'receipt_email',
    ]);
    $this->postJson('/api/v1/account/purchases/'.$order->uuid.'/review', ['stars' => 5])
        ->assertOk()->assertJsonPath('review.stars', 5);
});

test('owned course direct link works but other courses and preview are denied', function () {
    $buyer = accountPurchasesBuyer('owned-course-'.Str::random(8).'@example.test');
    $order = accountPurchasesOrder($buyer->email, isCourse: true);
    $order->update(['buyer_user_id' => $buyer->id]);
    $other = accountPurchasesOrder('unrelated-'.Str::random(8).'@example.test', isCourse: true);
    $courseId = $order->product->course->id;

    $this->actingAs($buyer, 'web')
        ->getJson('/api/v1/account/purchases/courses/'.$courseId)
        ->assertOk()->assertJsonPath('data.id', $courseId);
    $this->getJson('/api/v1/account/purchases/courses/'.$other->product->course->id)->assertNotFound();
    $this->getJson('/api/v1/account/purchases/courses/'.$courseId.'?preview=1')->assertForbidden();
});

