<?php

namespace Tests\Feature;

use App\Courses\Models\Course;
use App\Mail\ReactEmailMailable;
use App\Models\User;
use App\Storefront\Jobs\SendDigitalProductOrderRecoveryLink;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\DigitalProductOrderRecovery;
use App\Storefront\Models\ProductReview;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\OrderRecoveryService;
use Common\Workspaces\Actions\CreateWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Common\Core\Middleware\VerifyCsrfToken;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Common\Core\Middleware\EnsureFrontendRequestsAreStateful;
use RuntimeException;
use Tests\TestCase;

class CustomerOrderPortalTest extends TestCase
{
    use DatabaseTransactions;

    public function testCodeRequestAlwaysReturnsTheGenericResponse(): void
    {
        foreach (['not-an-email', 'unknown@example.test', ['buyer@example.test']] as $email) {
            $this->postJson('/api/v1/public/my-portal/request-code', ['email' => $email])
                ->assertOk()
                ->assertJson([
                    'message' => 'If paid purchases match that email address, we will send a sign-in code shortly.',
                ]);
        }
    }

    public function testMalformedCodeIsRejected(): void
    {
        $this->postJson('/api/v1/public/my-portal/verify-code', [
            'email' => 'buyer@example.test',
            'code' => ['123456'],
        ])->assertUnprocessable();
    }

    public function testPaidPurchaseRequestCreatesAnExpiringSignInChallenge(): void
    {
        RateLimiter::clear('digital-product-recovery:email:' . hash('sha256', 'buyer@example.test'));
        RateLimiter::clear('digital-product-recovery:ip:127.0.0.1');
        $this->createPaidOrder('buyer@example.test');

        $this->postJson('/api/v1/public/my-portal/request-code', ['email' => 'BUYER@example.test'])
            ->assertOk();

        $challenge = DigitalProductOrderRecovery::query()
            ->where('email_hash', hash('sha256', 'buyer@example.test'))
            ->first();

        $this->assertNotNull($challenge);
        $this->assertNotSame('buyer@example.test', $challenge->token_hash);
        $this->assertTrue($challenge->expires_at->isFuture());
    }

    public function testQueueOutageIsRecordedWithoutRevealingThatTheBuyerHasPurchases(): void
    {
        $email = 'queue-outage@example.test';
        $this->createPaidOrder($email);
        Exceptions::fake();
        Bus::shouldReceive('dispatch')
            ->once()
            ->with(\Mockery::type(SendDigitalProductOrderRecoveryLink::class))
            ->andThrow(new RuntimeException('Mail queue unavailable'));

        $endpoint = '/api/v1/public/my-portal/request-code';
        $unknown = $this->postJson($endpoint, ['email' => 'unknown@example.test'])->assertOk();
        $this->postJson($endpoint, ['email' => $email])->assertOk()->assertExactJson($unknown->json());

        $this->assertDatabaseHas('digital_product_order_recovery_deliveries', [
            'email_hash' => hash('sha256', $email),
            'event' => 'otp_email',
            'status' => 'failed',
            'failure_code' => 'mail_dispatch_failed',
        ]);
        Exceptions::assertReported(fn (RuntimeException $exception) => $exception->getMessage() === 'Mail queue unavailable');
    }

    public function testDefaultDatabaseWorkerSendsSignInCode(): void
    {
        $email = 'worker-otp@example.test';
        $this->createPaidOrder($email);
        config()->set('queue.default', 'database');
        config()->set('queue.connections.database.queue', 'portal-worker-test');
        Mail::fake();

        $this->postJson('/api/v1/public/my-portal/request-code', ['email' => $email])->assertOk();

        $this->assertDatabaseHas('jobs', ['queue' => 'portal-worker-test']);
        Mail::assertNothingSent();

        $this->assertSame(0, Artisan::call('queue:work', ['--once' => true]));

        Mail::assertSent(ReactEmailMailable::class, fn (ReactEmailMailable $mail) => $mail->hasTo($email));
        $this->assertDatabaseHas('digital_product_order_recovery_deliveries', [
            'email_hash' => hash('sha256', $email),
            'event' => 'otp_email',
            'status' => 'sent',
        ]);
        $this->assertDatabaseMissing('jobs', ['queue' => 'portal-worker-test']);
    }

    public function testExhaustedMailRetriesAreRecordedAsDeliveryFailure(): void
    {
        $email = 'delivery-outage@example.test';
        $this->createPaidOrder($email);
        Queue::fake([SendDigitalProductOrderRecoveryLink::class]);

        $this->postJson('/api/v1/public/my-portal/request-code', ['email' => $email])->assertOk();
        $job = Queue::pushed(SendDigitalProductOrderRecoveryLink::class)->sole();
        $job->failed(new RuntimeException('Mail transport unavailable'));

        $this->assertDatabaseHas('digital_product_order_recovery_deliveries', [
            'email_hash' => hash('sha256', $email),
            'event' => 'otp_email',
            'status' => 'failed',
            'failure_code' => 'mail_delivery_failed',
        ]);
    }

    public function testValidCodeCreatesAThirtyDayPortalSession(): void
    {
        $email = 'buyer@example.test';
        $emailHash = hash('sha256', $email);
        DigitalProductOrderRecovery::query()->create([
            'uuid' => (string) Str::uuid(),
            'email' => $email,
            'email_hash' => $emailHash,
            'token_hash' => hash('sha256', "{$emailHash}.123456"),
            'expires_at' => now()->addMinutes(10),
        ]);

        $this->postJson('/api/v1/public/my-portal/verify-code', [
            'email' => $email,
            'code' => '123456',
        ])->assertOk()
            ->assertCookie(OrderRecoveryService::COOKIE);
    }

    public function testIssuedCodeOpensTheLibraryAndCanOnlyBeUsedOnce(): void
    {
        Mail::fake();
        $email = 'issued-otp@example.test';
        $order = $this->createPaidOrder($email);
        $portal = '/api/v1/public/my-portal';

        $this->stateful()->postJson("{$portal}/request-code", ['email' => strtoupper($email)])->assertOk();

        $mail = Mail::sent(ReactEmailMailable::class, fn (ReactEmailMailable $mail) => $mail->hasTo($email))->sole();
        $this->assertSame(1, preg_match('/^[0-9]{6}$/m', $mail->renderText(), $matches));
        $input = ['email' => $email, 'code' => $matches[0]];

        $verification = $this->stateful()->postJson("{$portal}/verify-code", $input)->assertOk();
        $cookie = $verification->getCookie(OrderRecoveryService::COOKIE, decrypt: false);
        $this->assertTrue($cookie->isHttpOnly());

        $this->stateful()->postJson("{$portal}/verify-code", $input)->assertUnprocessable();
        $this->stateful()->withUnencryptedCookies([OrderRecoveryService::COOKIE => $cookie->getValue()])
            ->getJson("{$portal}/library")
            ->assertOk()
            ->assertJsonPath('orders.0.id', $order->uuid);
    }

    public function testVerifiedBrowserSessionCanLoadItsPaidPurchases(): void
    {
        $email = 'buyer@example.test';
        $order = $this->createPaidOrder($email);
        $emailHash = hash('sha256', $email);
        DigitalProductOrderRecovery::query()->create([
            'uuid' => (string) Str::uuid(),
            'email' => $email,
            'email_hash' => $emailHash,
            'token_hash' => hash('sha256', "{$emailHash}.123456"),
            'expires_at' => now()->addMinutes(10),
        ]);

        $verification = $this->stateful()->postJson('/api/v1/public/my-portal/verify-code', [
            'email' => $email,
            'code' => '123456',
        ])->assertOk();
        $cookie = $verification->getCookie(OrderRecoveryService::COOKIE, decrypt: false);

        $this->assertNotNull($cookie);
        $this->stateful()->withUnencryptedCookies([OrderRecoveryService::COOKIE => $cookie->getValue()])
            ->getJson('/api/v1/public/my-portal/purchases')
            ->assertOk()
            ->assertJsonPath('orders.0.id', $order->uuid)
            ->assertJsonPath('orders.0.product_type', 'digital')
            ->assertJsonPath('orders.0.course_id', null);
    }

    public function testPortalPurchasesIncludeCourseMetadata(): void
    {
        $email = 'course-buyer@example.test';
        $order = $this->createPaidCourseOrder($email);
        $session = $this->portalSessionFor($email);

        $this->stateful()
            ->withUnencryptedCookies([OrderRecoveryService::COOKIE => $session['cookie']])
            ->getJson('/api/v1/public/my-portal/purchases')
            ->assertOk()
            ->assertJsonPath('orders.0.id', $order->uuid)
            ->assertJsonPath('orders.0.product_type', 'course')
            ->assertJsonPath('orders.0.course_id', $order->product->course->id);
    }

    public function testPurchaseReceiptIsAvailableOnlyToItsVerifiedBuyer(): void
    {
        $email = 'receipt-buyer@example.test';
        $order = $this->createPaidOrder($email);
        $otherOrder = $this->createPaidOrder('other-receipt-buyer@example.test');
        $url = route('myportal.purchase.receipt', ['order' => $order->uuid], absolute: false);

        $this->get($url)->assertRedirect(route('myportal', ['recovery' => '1']));
        $session = $this->portalSessionFor($email);
        $this->withUnencryptedCookie(OrderRecoveryService::COOKIE, $session['cookie'])
            ->get(route('myportal.purchase.receipt', ['order' => $otherOrder->uuid], absolute: false))
            ->assertNotFound();

        $receipt = $this->get($url)
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertDownload("linket-order-{$order->uuid}.pdf");
        $this->assertStringContainsString('no-store', $receipt->headers->get('Cache-Control'));
        $this->assertStringStartsWith('%PDF-', $receipt->getContent());

        $order->update(['status' => 'pending_payment']);
        $this->get($url)->assertNotFound();
    }

    public function testExpiredBrowserSessionCannotLoadPurchases(): void
    {
        $email = 'buyer@example.test';
        $this->createPaidOrder($email);
        $emailHash = hash('sha256', $email);
        $recovery = DigitalProductOrderRecovery::query()->create([
            'uuid' => (string) Str::uuid(),
            'email' => $email,
            'email_hash' => $emailHash,
            'token_hash' => hash('sha256', "{$emailHash}.123456"),
            'expires_at' => now()->addMinutes(10),
        ]);
        $verification = $this->stateful()->postJson('/api/v1/public/my-portal/verify-code', [
            'email' => $email,
            'code' => '123456',
        ])->assertOk();
        $cookie = $verification->getCookie(OrderRecoveryService::COOKIE, decrypt: false);
        $recovery->update(['session_expires_at' => now()->subSecond()]);

        $this->stateful()->withUnencryptedCookies([OrderRecoveryService::COOKIE => $cookie->getValue()])
            ->getJson('/api/v1/public/my-portal/purchases')
            ->assertForbidden();
    }

    public function testFiveFailedOtpAttemptsInvalidateTheChallenge(): void
    {
        $email = 'buyer@example.test';
        $emailHash = hash('sha256', $email);
        DigitalProductOrderRecovery::query()->create([
            'uuid' => (string) Str::uuid(),
            'email' => $email,
            'email_hash' => $emailHash,
            'token_hash' => hash('sha256', "{$emailHash}.123456"),
            'expires_at' => now()->addMinutes(10),
        ]);

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/v1/public/my-portal/verify-code', ['email' => $email, 'code' => '000000'])
                ->assertUnprocessable();
        }

        $this->postJson('/api/v1/public/my-portal/verify-code', ['email' => $email, 'code' => '123456'])
            ->assertUnprocessable();
    }

    public function testPortalListsOnlyPaidPurchasesForTheVerifiedEmail(): void
    {
        $order = $this->createPaidOrder('buyer@example.test');
        $recovery = $this->portalSessionFor('buyer@example.test');

        $this->assertNotNull(app(OrderRecoveryService::class)->current(Request::create('/', 'GET', [], [
            OrderRecoveryService::COOKIE => $recovery['cookie'],
        ])));

        $orders = app(OrderRecoveryService::class)->paidOrders(
            app(OrderRecoveryService::class)->current(Request::create('/', 'GET', [], [
                OrderRecoveryService::COOKIE => $recovery['cookie'],
            ])),
        )->get();

        $this->assertSame($order->uuid, $orders->first()->uuid);
    }

    public function testVerifiedPortalSessionCanCreateAReviewForItsPurchase(): void
    {
        settings()->save(['storefront.reviews_enabled' => true]);
        $order = $this->createPaidOrder('buyer@example.test');
        $session = $this->portalSessionFor('buyer@example.test');

        (new \App\Storefront\Controllers\CustomerOrderPortalController())->review(
            Request::create('/api/v1/public/my-portal/purchases/' . $order->uuid . '/review', 'POST', [
                'stars' => 5,
                'title' => 'Excellent guide',
                'review' => 'Exactly what I needed.',
            ], [OrderRecoveryService::COOKIE => $session['cookie']]),
            $order->uuid,
        );

        $review = ProductReview::query()->where('storefront_order_id', $order->id)->first();
        $this->assertNotNull($review);
        $this->assertSame('Excellent guide', $review->title);
    }

    public function testVerifiedBuyerCanSaveAStarOnlyReviewAndClearOptionalText(): void
    {
        settings()->save(['storefront.reviews_enabled' => true]);
        $order = $this->createPaidOrder('buyer@example.test');
        $session = $this->portalSessionFor('buyer@example.test');
        $controller = new \App\Storefront\Controllers\CustomerOrderPortalController();
        $path = '/api/v1/public/my-portal/purchases/' . $order->uuid . '/review';
        $cookies = [OrderRecoveryService::COOKIE => $session['cookie']];

        $response = $controller->review(Request::create($path, 'POST', ['stars' => 4], $cookies), $order->uuid);
        $this->assertSame(['stars' => 4, 'title' => null, 'review' => null], $response['review']);

        $controller->review(Request::create($path, 'POST', [
            'stars' => 5,
            'title' => 'Excellent guide',
            'review' => 'Exactly what I needed.',
        ], $cookies), $order->uuid);
        $response = $controller->review(Request::create($path, 'POST', ['stars' => 2], $cookies), $order->uuid);

        $this->assertSame(['stars' => 2, 'title' => null, 'review' => null], $response['review']);
        $review = ProductReview::query()->where('storefront_order_id', $order->id)->sole();
        $this->assertSame(2, (int) $review->ratings()->where('key', 'overall')->sole()->value);
        $this->assertFalse($review->recommend);
    }

    public function testPortalVerificationEncryptsItsSessionCookieWithoutCsrfValidation(): void
    {
        $route = collect(app('router')->getRoutes()->getRoutes())
            ->first(fn ($route) => $route->uri() === 'api/v1/public/my-order/verify-code');

        $this->assertNotNull($route);
        $this->assertContains(EnsureFrontendRequestsAreStateful::class, $route->excludedMiddleware());
        $this->assertContains(VerifyCsrfToken::class, $route->excludedMiddleware());
    }

    public function testPublicReviewSubmissionRoutesAreUnavailable(): void
    {
        $this->postJson('/api/v1/public/biolinks/1/digital-products/1/reviews')->assertMethodNotAllowed();
        $this->postJson('/api/v1/public/stores/1/digital-products/1/reviews')->assertMethodNotAllowed();
    }

    public function testVerifiedAccountOpensHistoricalOrdersAndCoursesWithoutPurchaseOtp(): void
    {
        settings()->save(['require_email_confirmation' => true]);
        Queue::fake();
        $email = 'account-purchases-'.Str::random(8).'@example.test';
        $buyer = $this->accountBuyer($email);
        $order = $this->createPaidOrder(strtoupper($email));
        $course = $this->createPaidCourseOrder($email);
        $other = $this->createPaidOrder('unrelated-'.Str::random(8).'@example.test');

        $this->stateful()->actingAs($buyer, 'web')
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
    }

    public function testAccountLibraryRejectsGuestAndUnverifiedAccount(): void
    {
        $this->stateful()->getJson('/api/v1/account/purchases/library')->assertUnauthorized();
        $buyer = $this->accountBuyer('unverified-'.Str::random(8).'@example.test', false);
        $this->actingAs($buyer, 'web')->getJson('/api/v1/account/purchases/library')->assertForbidden();
    }

    public function testAccountOwnershipDoesNotTransferWhenEmailChanges(): void
    {
        settings()->save(['require_email_confirmation' => true]);
        $email = 'former-email-'.Str::random(8).'@example.test';
        $buyer = $this->accountBuyer($email);
        $order = $this->createPaidOrder($email);
        $order->update(['buyer_user_id' => $buyer->id]);
        $buyer->update(['email' => 'replacement-'.Str::random(8).'@example.test', 'email_verified_at' => now()]);
        $this->accountBuyer($email);

        $this->stateful()->actingAs($buyer, 'web')
            ->getJson('/api/v1/account/purchases/library')->assertOk()->assertJsonFragment(['id' => $order->uuid]);
        $this->assertSame($buyer->id, $order->fresh()->buyer_user_id);
    }

    public function testAnotherAccountCannotUseHistoricalEmailOrRecoveryCookieToAccessOwnedPurchase(): void
    {
        settings()->save(['require_email_confirmation' => true]);
        $email = 'recycled-email-'.Str::random(8).'@example.test';
        $owner = $this->accountBuyer('replacement-'.Str::random(8).'@example.test');
        $order = $this->createPaidOrder($email);
        $order->update(['buyer_user_id' => $owner->id]);
        $other = $this->accountBuyer($email);
        $unassigned = $this->createPaidOrder($email);
        $session = $this->portalSessionFor($email);

        $this->stateful()->actingAs($other, 'web')->withUnencryptedCookies([OrderRecoveryService::COOKIE => $session['cookie']])
            ->getJson('/api/v1/account/purchases/library')->assertOk()->assertJsonMissing(['id' => $order->uuid]);
        $this->get(route('account.purchases.receipt', ['order' => $order->uuid], absolute: false))->assertNotFound();
        $this->postJson('/api/v1/account/purchases/'.$order->uuid.'/resend-receipt')->assertNotFound();
        $this->getJson('/api/v1/public/my-portal/purchases')->assertOk()->assertJsonMissing(['id' => $order->uuid]);
        $this->assertSame($owner->id, $order->fresh()->buyer_user_id);
        $this->assertNull($unassigned->fresh()->buyer_user_id);
    }

    public function testNativeSanctumTokenCanReadOnlyItsAccountPurchases(): void
    {
        $buyer = $this->accountBuyer('mobile-buyer-'.Str::random(8).'@example.test');
        $order = $this->createPaidOrder($buyer->email);
        $order->update(['buyer_user_id' => $buyer->id]);
        $other = $this->createPaidOrder('not-mobile-buyer-'.Str::random(8).'@example.test');
        $token = $buyer->createToken('Synthetic native purchases test')->plainTextToken;

        $this->withToken($token)->getJson('/api/v1/account/purchases/library')
            ->assertOk()->assertJsonFragment(['id' => $order->uuid])->assertJsonMissing(['id' => $other->uuid]);
    }

    public function testAccountOrdersShowPendingStatusButDoNotProvidePaidAccess(): void
    {
        $buyer = $this->accountBuyer('status-'.Str::random(8).'@example.test');
        $order = $this->createPaidOrder($buyer->email);
        $order->update(['buyer_user_id' => $buyer->id, 'status' => 'pending_payment', 'paid_at' => null]);

        $this->stateful()->actingAs($buyer, 'web')->getJson('/api/v1/account/purchases/library')
            ->assertOk()->assertJsonPath('orders.0.status', 'pending')
            ->assertJsonPath('orders.0.receipt_url', null)
            ->assertJsonPath('orders.0.downloads', []);
        $this->get(route('account.purchases.receipt', ['order' => $order->uuid], absolute: false))->assertNotFound();
    }

    public function testVerifiedBuyerWithNoWorkspaceOrOrdersReceivesTrueEmptyLibrary(): void
    {
        $buyer = $this->accountBuyer('empty-'.Str::random(8).'@example.test');
        $this->stateful()->actingAs($buyer, 'web')->getJson('/api/v1/account/purchases/library')
            ->assertOk()->assertJsonPath('orders', [])->assertJsonPath('courses', []);
    }

    public function testDisabledEmailConfirmationDoesNotClaimUnlinkedHistoricalOrder(): void
    {
        settings()->save(['require_email_confirmation' => false]);
        $buyer = $this->accountBuyer('confirmation-disabled-'.Str::random(8).'@example.test');
        $order = $this->createPaidOrder($buyer->email);

        $this->stateful()->actingAs($buyer, 'web')->getJson('/api/v1/account/purchases/library')
            ->assertOk()->assertJsonMissing(['id' => $order->uuid]);
        $this->assertNull($order->fresh()->buyer_user_id);
    }

    public function testVerifiedAccountCanDownloadAndResendItsReceiptAndSubmitReview(): void
    {
        settings()->save(['storefront.reviews_enabled' => true]);
        Queue::fake();
        $buyer = $this->accountBuyer('owned-receipt-'.Str::random(8).'@example.test');
        $order = $this->createPaidOrder($buyer->email);
        $order->update(['buyer_user_id' => $buyer->id]);

        $this->stateful()->actingAs($buyer, 'web');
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
    }

    public function testOwnedCourseDirectLinkWorksButOtherCoursesAndPreviewAreDenied(): void
    {
        $buyer = $this->accountBuyer('owned-course-'.Str::random(8).'@example.test');
        $order = $this->createPaidCourseOrder($buyer->email);
        $order->update(['buyer_user_id' => $buyer->id]);
        $other = $this->createPaidCourseOrder('unrelated-'.Str::random(8).'@example.test');
        $courseId = $order->product->course->id;

        $this->stateful()->actingAs($buyer, 'web')
            ->getJson('/api/v1/account/purchases/courses/'.$courseId)
            ->assertOk()->assertJsonPath('data.id', $courseId);
        $this->getJson('/api/v1/account/purchases/courses/'.$other->product->course->id)->assertNotFound();
        $this->getJson('/api/v1/account/purchases/courses/'.$courseId.'?preview=1')->assertForbidden();
    }

    private function accountBuyer(string $email, bool $verified = true): User
    {
        return User::query()->forceCreate([
            'name' => 'Purchase buyer',
            'username' => 'buyer-'.Str::random(12),
            'email' => $email,
            'password' => bcrypt('password'),
            'email_verified_at' => $verified ? now() : null,
        ]);
    }

    private function createPaidOrder(string $buyerEmail): StorefrontOrder
    {
        $creator = User::query()->forceCreate([
            'name' => 'Portal Creator',
            'username' => 'portal-creator-' . Str::random(8),
            'email' => Str::random(8) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $product = DigitalProduct::query()->create([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Customer guide',
            'price_cents' => 2500,
            'currency' => 'ETB',
            'status' => 'approved',
            'type' => 'digital',
        ]);

        return StorefrontOrder::query()->create([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'creator_id' => $creator->id,
            'buyer_email' => $buyerEmail,
            'currency' => 'ETB',
            'gross_amount_cents' => 2500,
            'commission_bps' => 1000,
            'platform_fee_cents' => 250,
            'creator_earnings_cents' => 2250,
            'status' => 'paid',
            'paid_at' => now(),
        ]);
    }

    private function createPaidCourseOrder(string $buyerEmail): StorefrontOrder
    {
        $creator = User::query()->forceCreate([
            'name' => 'Course Creator',
            'username' => 'course-creator-' . Str::random(8),
            'email' => Str::random(8) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $product = DigitalProduct::query()->create([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Purchased course',
            'price_cents' => 4900,
            'currency' => 'ETB',
            'status' => 'approved',
            'type' => 'course',
        ]);
        Course::query()->create([
            'digital_product_id' => $product->id,
            'instructor_user_id' => $creator->id,
            'published_at' => now(),
        ]);

        return StorefrontOrder::query()->create([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'creator_id' => $creator->id,
            'buyer_email' => $buyerEmail,
            'currency' => 'ETB',
            'gross_amount_cents' => 4900,
            'commission_bps' => 1000,
            'platform_fee_cents' => 490,
            'creator_earnings_cents' => 4410,
            'status' => 'paid',
            'paid_at' => now(),
        ])->fresh('product.course');
    }

    /** @return array{cookie: string} */
    private function portalSessionFor(string $email): array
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

        return ['cookie' => "{$recovery->uuid}.{$sessionToken}"];
    }

    private function stateful(): static
    {
        config()->set('app.url', 'http://localhost');
        config()->set('sanctum.stateful', ['localhost']);

        return $this->withCredentials()->withHeader('Referer', 'http://localhost');
    }
}
