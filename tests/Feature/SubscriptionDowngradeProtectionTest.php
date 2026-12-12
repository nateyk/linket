<?php

namespace Tests\Feature;

use App\Courses\Models\Chapter;
use App\Courses\Models\Course;
use App\Courses\Models\Enrollment;
use App\Courses\Models\Lesson;
use App\Entitlements\Entitlements;
use App\Models\User;
use App\Payments\Commands\ProcessChapaSubscriptionRenewals;
use App\Payments\Notifications\ChapaSubscriptionStatusNotification;
use App\Storefront\DigitalProductMutationService;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\DownloadEntitlement;
use App\Storefront\Models\StorefrontOrder;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;
use Common\Files\FileEntry;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class SubscriptionDowngradeProtectionTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        settings()->save(['billing.enable' => true]);

        if (!Product::query()->where('is_default', true)->exists()) {
            $freePlan = Product::query()->where('free', true)->first();
            if ($freePlan) {
                $freePlan->update(['is_default' => true]);
            } else {
                Product::query()->create([
                    'name' => 'Free',
                    'uuid' => (string) Str::uuid(),
                    'free' => true,
                    'is_default' => true,
                    'position' => 1,
                    'storefront_benefits' => config('store.default_benefits'),
                ]);
            }
        }
    }

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();

        parent::tearDown();
    }

    public function test_buyer_download_and_course_access_survive_creator_subscription_expiry(): void
    {
        $this->freezeTime();
        [$creator, $workspace] = $this->createCreator();
        $this->createProSubscription($creator, [
            'ends_at' => now()->addDay(),
            'renews_at' => null,
        ]);
        $creator->refresh();
        $this->assertFalse(app(Entitlements::class)->planFor($creator)->free);

        $downloadProduct = $this->createProduct($creator, $workspace, 'Downloadable guide');
        $downloadFile = $this->createFile($creator, $workspace, 'buyer-guide.pdf');
        $downloadProduct->files()->attach($downloadFile->id);
        $buyer = User::factory()->create();
        $downloadOrder = $this->createPaidOrder($downloadProduct, $creator, $buyer);
        $download = DownloadEntitlement::query()->create([
            'token' => (string) Str::uuid(),
            'storefront_order_id' => $downloadOrder->id,
            'file_entry_id' => $downloadFile->id,
            'download_count' => 0,
            'download_limit' => 10,
            'expires_at' => now()->addDays(3),
        ]);

        [$course, $enrollment, $lesson] = $this->createPurchasedCourse($creator, $workspace, $buyer);

        $this->travel(2)->days();
        $creator->refresh();
        $this->assertTrue(app(Entitlements::class)->planFor($creator)->free);

        $disk = $downloadFile->getDisk();
        $storagePath = $downloadFile->getStoragePath();
        $disk->put($storagePath, 'buyer download content');

        try {
            $url = URL::temporarySignedRoute(
                'storefront.download',
                now()->addHour(),
                ['token' => $download->token],
            );
            $this->get($url)->assertOk();
        } finally {
            $disk->delete($storagePath);
        }

        $this->stateful()->actingAs($buyer)
            ->getJson("/api/v1/courses/{$course->id}/learn/lessons/{$lesson->id}?workspace_id={$workspace->id}")
            ->assertOk()
            ->assertJsonPath('data.title', 'Purchased lesson');

        $this->assertSame(1, $download->fresh()->download_count);
        $this->assertNull($download->fresh()->revoked_at);
        $this->assertSame('active', $enrollment->fresh()->status);
    }

    /** @return array{Course, Enrollment, Lesson} */
    private function createPurchasedCourse(User $creator, Workspace $workspace, User $buyer): array
    {
        $courseProduct = $this->createProduct($creator, $workspace, 'Purchased course', ['type' => 'course']);
        $course = Course::query()->create([
            'digital_product_id' => $courseProduct->id,
            'published_at' => now(),
        ]);
        $courseOrder = $this->createPaidOrder($courseProduct, $creator, $buyer);
        $enrollment = Enrollment::query()->create([
            'course_id' => $course->id,
            'user_id' => $buyer->id,
            'storefront_order_id' => $courseOrder->id,
            'status' => 'active',
            'enrolled_at' => now(),
        ]);
        $chapter = Chapter::query()->create([
            'course_id' => $course->id,
            'title' => 'Chapter 1',
            'sort_order' => 0,
        ]);
        $lesson = Lesson::query()->create([
            'chapter_id' => $chapter->id,
            'course_id' => $course->id,
            'title' => 'Purchased lesson',
            'status' => 'published',
            'content_type' => 'readable',
            'content' => '<p>Paid course content</p>',
            'sort_order' => 0,
        ]);

        return [$course, $enrollment, $lesson];
    }

    /** @return array{DigitalProduct, DigitalProduct, Course, DigitalProduct, DigitalProduct} */
    private function createDowngradedCreatorContent(User $creator, Workspace $workspace): array
    {
        $existingProduct = $this->createProduct($creator, $workspace, 'Existing paid product');
        $existingCourseProduct = $this->createProduct($creator, $workspace, 'Existing course', ['type' => 'course']);
        $existingCourse = Course::query()->create([
            'digital_product_id' => $existingCourseProduct->id,
            'published_at' => now(),
        ]);
        $restoredProduct = $this->createProduct($creator, $workspace, 'Archived product', ['status' => 'archived']);
        $file = $this->createFile($creator, $workspace, 'publication.pdf');
        $restoredProduct->files()->attach($file->id);
        $newDraft = $this->createProduct($creator, $workspace, 'New draft', ['status' => 'draft']);
        $newDraft->files()->attach($file->id);

        return [$existingProduct, $existingCourseProduct, $existingCourse, $restoredProduct, $newDraft];
    }

    public function test_downgraded_creator_can_manage_existing_content_but_new_and_restored_publications_obey_free_quotas(): void
    {
        $this->freezeTime();
        [$creator, $workspace] = $this->createCreator();
        $this->createProSubscription($creator, [
            'ends_at' => now()->subSecond(),
            'renews_at' => null,
        ]);
        $freePlan = Product::query()->where('is_default', true)->firstOrFail();
        $freePlan->update([
            'storefront_benefits' => array_merge($freePlan->storefront_benefits ?? [], [
                'max_products' => 1,
                'max_paid_products' => 1,
                'max_courses' => 0,
                'course_creation_enabled' => false,
            ]),
        ]);
        $creator->refresh();

        [$existingProduct, $existingCourseProduct, $existingCourse, $restoredProduct, $newDraft] = $this->createDowngradedCreatorContent($creator, $workspace);

        $this->assertTrue(app(Entitlements::class)->planFor($creator)->free);

        $updatedProduct = app(DigitalProductMutationService::class)->update(
            $existingProduct,
            ['title' => 'Existing product updated'],
            null,
            $creator,
        );
        $updatedCourse = app(DigitalProductMutationService::class)->update(
            $existingCourseProduct,
            ['title' => 'Existing course updated'],
            null,
            $creator,
        );

        $this->assertSame('Existing product updated', $updatedProduct->title);
        $this->assertSame('Existing course updated', $updatedCourse->title);
        $this->assertSame('approved', $existingProduct->fresh()->status);
        $this->assertNotNull($existingCourse->fresh()->published_at);

        ActiveWorkspace::clearCache();
        $this->stateful()->actingAs($creator)
            ->postJson("/api/v1/items/{$restoredProduct->id}/unarchive?workspace_id={$workspace->id}")
            ->assertOk()
            ->assertJsonPath('data.status', 'draft');

        settings()->save(['product.adding_requires_review' => 0]);
        $limitMessage = "You've reached your {$freePlan->name} limit of 1 digital products.";
        $this->postJson("/api/v1/items/{$newDraft->id}/submit?workspace_id={$workspace->id}")
            ->assertUnprocessable()
            ->assertJsonPath('message', $limitMessage);
        $this->postJson("/api/v1/items/{$restoredProduct->id}/submit?workspace_id={$workspace->id}")
            ->assertUnprocessable()
            ->assertJsonPath('message', $limitMessage);

        $this->postJson('/api/v1/items?workspace_id='.$workspace->id, [
            'title' => 'New course',
            'type' => 'course',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'file_ids' => [],
        ])->assertForbidden();

        $this->assertSame('approved', $existingProduct->fresh()->status);
        $this->assertSame('approved', $existingCourseProduct->fresh()->status);
        $this->assertNotNull($existingCourse->fresh()->published_at);
        $this->assertSame('draft', $newDraft->fresh()->status);
        $this->assertSame('draft', $restoredProduct->fresh()->status);
    }

    public function test_chapa_expiry_falls_back_to_free_without_deleting_or_unpublishing_existing_content(): void
    {
        $this->freezeTime();
        Notification::fake();
        [$creator, $workspace] = $this->createCreator();
        $subscription = $this->createProSubscription($creator, [
            'gateway_name' => 'chapa',
            'renews_at' => now()->subDays(8),
        ]);
        $products = collect(range(1, 6))
            ->map(fn (int $number): DigitalProduct => $this->createProduct(
                $creator,
                $workspace,
                "Existing product {$number}",
            ));
        $buyer = User::factory()->create();
        $downloadFile = $this->createFile($creator, $workspace, 'expiry-download.pdf');
        $products->first()->files()->attach($downloadFile->id);
        $downloadOrder = $this->createPaidOrder($products->first(), $creator, $buyer);
        $download = DownloadEntitlement::query()->create([
            'token' => (string) Str::uuid(),
            'storefront_order_id' => $downloadOrder->id,
            'file_entry_id' => $downloadFile->id,
            'download_count' => 0,
            'download_limit' => 10,
            'expires_at' => now()->addDay(),
        ]);
        $courseProduct = $this->createProduct($creator, $workspace, 'Existing published course', ['type' => 'course']);
        $course = Course::query()->create([
            'digital_product_id' => $courseProduct->id,
            'published_at' => now(),
        ]);
        $courseOrder = $this->createPaidOrder($courseProduct, $creator, $buyer);
        $enrollment = Enrollment::query()->create([
            'course_id' => $course->id,
            'user_id' => $buyer->id,
            'storefront_order_id' => $courseOrder->id,
            'status' => 'active',
            'enrolled_at' => now(),
        ]);

        $this->assertFalse(app(Entitlements::class)->planFor($creator)->free);

        app(ProcessChapaSubscriptionRenewals::class)->handle();
        $creator->refresh();
        $subscription->refresh();

        $this->assertSame('expired', $subscription->gateway_status);
        $this->assertNotNull($subscription->ends_at);
        $this->assertNull($subscription->renews_at);
        $this->assertTrue(app(Entitlements::class)->planFor($creator)->free);
        $this->assertSame(6, DigitalProduct::query()->whereIn('id', $products->pluck('id'))->count());
        $this->assertSame(
            ['approved'],
            DigitalProduct::query()->whereIn('id', $products->pluck('id'))->distinct()->pluck('status')->all(),
        );
        $this->assertSame('approved', $courseProduct->fresh()->status);
        $this->assertNotNull($course->fresh()->published_at);
        $this->assertNull($download->fresh()->revoked_at);
        $this->assertSame('active', $enrollment->fresh()->status);
        Notification::assertSentTo($creator, ChapaSubscriptionStatusNotification::class);
    }

    /**
     * @return array{User, Workspace}
     */
    private function createCreator(): array
    {
        $token = Str::lower(Str::random(12));
        $creator = User::query()->forceCreate([
            'name' => 'Creator '.$token,
            'username' => $token,
            'email' => "{$token}@example.test",
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);

        return [$creator, $workspace];
    }

    private function createProSubscription(User $creator, array $overrides = []): Subscription
    {
        $plan = Product::query()->create([
            'name' => 'SUB-05 Pro '.Str::random(6),
            'uuid' => (string) Str::uuid(),
            'free' => false,
            'position' => 3,
            'storefront_benefits' => [
                'max_products' => null,
                'max_free_products' => null,
                'max_paid_products' => null,
                'max_courses' => null,
                'max_upload_bytes' => null,
                'course_creation_enabled' => true,
            ],
        ]);
        $price = Price::query()->create([
            'product_id' => $plan->id,
            'amount' => 5000,
            'currency' => 'ETB',
            'interval' => 'month',
            'interval_count' => 1,
        ]);

        return Subscription::query()->create(array_merge([
            'user_id' => $creator->id,
            'product_id' => $plan->id,
            'price_id' => $price->id,
            'gateway_name' => 'none',
            'gateway_status' => 'active',
            'renews_at' => now()->addMonth(),
            'ends_at' => null,
        ], $overrides));
    }

    private function createProduct(
        User $creator,
        Workspace $workspace,
        string $title,
        array $attributes = [],
    ): DigitalProduct {
        $status = $attributes['status'] ?? 'approved';

        return DigitalProduct::query()->create([
            'uuid' => (string) Str::uuid(),
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => $title,
            'price_cents' => 1000,
            'currency' => 'ETB',
            'type' => $attributes['type'] ?? 'digital',
            'status' => $status,
            'approved_at' => $status === 'approved' ? now() : null,
        ]);
    }

    private function createFile(User $creator, Workspace $workspace, string $name): FileEntry
    {
        return FileEntry::query()->create([
            'name' => $name,
            'file_name' => $name,
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'type' => 'file',
            'file_size' => 100,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
    }

    private function createPaidOrder(DigitalProduct $product, User $creator, User $buyer): StorefrontOrder
    {
        return StorefrontOrder::query()->create([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'creator_id' => $creator->id,
            'buyer_user_id' => $buyer->id,
            'buyer_email' => $buyer->email,
            'currency' => 'ETB',
            'gross_amount_cents' => 5000,
            'commission_bps' => 500,
            'platform_fee_cents' => 250,
            'creator_earnings_cents' => 4750,
            'status' => 'paid',
            'paid_at' => now(),
        ]);
    }

    private function stateful(): static
    {
        $csrfToken = 'test-csrf-token';

        return $this->withSession(['_token' => $csrfToken])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $csrfToken);
    }
}
