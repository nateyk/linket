<?php

namespace Tests\Feature;

use App\Models\User;
use App\Payments\ChapaGateway;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\StorefrontBenefits;
use App\Storefront\StorefrontCheckout;
use Common\Billing\Models\Product;
use Common\Files\FileEntry;
use Common\Permissions\Models\Permission;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Database\Seeders\RolesTableSeeder;
use Common\Workspaces\Models\Workspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class PublishedItemQuotaTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesTableSeeder::class);
        config()->set('storefront.currency', 'ETB');
        config()->set('store.payout_hold_days', 0);
        settings()->save(['billing.enable' => true]);

        if (!Product::where('is_default', true)->exists()) {
            $existing = Product::where('free', true)->first();
            if ($existing) {
                $existing->update(['is_default' => true]);
            } else {
                Product::create([
                    'name' => 'Free',
                    'uuid' => Str::uuid(),
                    'free' => true,
                    'is_default' => true,
                    'position' => 1,
                    'storefront_benefits' => config('storefront.default_benefits'),
                ]);
            }
        }
    }

    private function createAdmin(): User
    {
        $user = User::query()->forceCreate([
            'name' => 'Admin ' . Str::random(6),
            'username' => Str::lower(Str::random(10)),
            'email' => Str::random(8) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        $user->permissions()->attach(
            Permission::query()->firstOrCreate(['name' => 'admin']),
        );

        return $user;
    }


    private function stateful(): static
    {
        $csrfToken = 'test-csrf-token';

        return $this->withSession(['_token' => $csrfToken])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $csrfToken);
    }


    private function createCreator(): User
    {
        $user = User::query()->forceCreate([
            'name' => 'Creator ' . Str::random(6),
            'username' => Str::lower(Str::random(10)),
            'email' => Str::random(8) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);

        if (!Workspace::query()->where('owner_id', $user->id)->where('is_personal', true)->exists()) {
            (new CreateWorkspace())->createPersonalWorkspace($user);
        }

        return $user;
    }


    /** @return array{DigitalProduct, DigitalProduct, FileEntry} */
    private function preparePublishedQuotaScenario(User $creator, Workspace $workspace): array
    {
        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_products' => 2,
            'max_free_products' => 5,
            'max_paid_products' => 5,
            'max_courses' => 2,
            'course_creation_enabled' => true,
        ])]);
        $creator->refresh();

        config(['store.max_draft_products' => 4]);
        $paid = $this->createQuotaProduct($creator, $workspace, [
            'type' => 'digital',
            'price_cents' => 1000,
            'status' => 'approved',
        ]);
        $this->createQuotaProduct($creator, $workspace, [
            'type' => 'ebook',
            'price_cents' => 0,
            'status' => 'approved',
        ]);
        $courseProduct = $this->createQuotaProduct($creator, $workspace, [
            'type' => 'course',
            'price_cents' => 1000,
            'status' => 'approved',
        ]);
        \App\Courses\Models\Course::query()->create([
            'digital_product_id' => $courseProduct->id,
            'published_at' => now(),
        ]);
        $archived = $this->createQuotaProduct($creator, $workspace, ['type' => 'digital', 'price_cents' => 1000, 'status' => 'archived']);

        $file = FileEntry::query()->create([
            'name' => 'quota.pdf',
            'file_name' => 'quota.pdf',
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'file_size' => 100,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
        return [$paid, $archived, $file];
    }

    public function testDigitalAndCourseQuotasAreIndependentAndArchivedItemsDoNotConsumeSlots(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        [$paid, $archived, $file] = $this->preparePublishedQuotaScenario($creator, $workspace);
<<<<<<< HEAD
        $paid->files()->attach($file->id);
=======
>>>>>>> refs/remotes/origin/main
        $this->stateful()->actingAs($creator);
        $payload = [
            'title' => 'New product',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'file_ids' => [$file->id],
        ];
        $this->getJson('/api/v1/usage')->assertOk()
            ->assertJsonPath('data.digital_products.used', 2)
            ->assertJsonPath('data.free_products.used', 1)
            ->assertJsonPath('data.paid_products.used', 1)
            ->assertJsonPath('data.digital_products.create.allowed', true)
            ->assertJsonPath('data.draft_products.used', 0)
            ->assertJsonPath('data.draft_products.total', 4)
<<<<<<< HEAD
            ->assertJsonPath('data.courses.used', 1)
            ->assertJsonPath('data.storage.used', 100);
=======
            ->assertJsonPath('data.courses.used', 1);
>>>>>>> refs/remotes/origin/main
        $newProduct = $this->postJson('/api/v1/items', $payload)->assertCreated();
        $newProductId = $newProduct->json('data.id');
        $this->putJson("/api/v1/items/{$paid->id}", $payload)->assertOk();
        $this->postJson("/api/v1/items/{$paid->id}/duplicate")->assertCreated();

        $coursePayload = [
            'title' => 'New course',
            'type' => 'course',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'file_ids' => [],
        ];
        $this->postJson('/api/v1/items', $coursePayload)->assertCreated();
        $this->postJson('/api/v1/items', $coursePayload)->assertCreated();

        $this->postJson('/api/v1/items', $payload)->assertUnprocessable()
            ->assertJsonPath('message', "You've reached the limit of 4 drafts.");
        $this->postJson("/api/v1/items/{$archived->id}/unarchive")->assertUnprocessable();
        $this->postJson("/api/v1/items/{$newProductId}/archive")->assertOk();
        $this->postJson("/api/v1/items/{$archived->id}/unarchive")->assertOk()
            ->assertJsonPath('data.status', 'draft');
        $this->postJson("/api/v1/items/{$paid->id}/archive")->assertOk();
        $this->getJson('/api/v1/usage')->assertOk()
            ->assertJsonPath('data.digital_products.used', 1)
            ->assertJsonPath('data.draft_products.used', 4)
            ->assertJsonPath('data.digital_products.create.allowed', false);
    }

    public function testFreePublishedDigitalProductLimitIsFiveAndDraftsRemainCreatable(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_products' => 5,
            'max_free_products' => 5,
            'max_paid_products' => 5,
        ])]);
        config(['store.max_draft_products' => 6]);

        foreach (range(1, 5) as $number) {
            $this->createQuotaProduct($creator, $workspace, [
                'title' => "Published digital {$number}",
                'type' => 'digital',
                'price_cents' => 1000,
                'status' => 'approved',
            ]);
        }

        $this->actingAs($creator);
        \Common\Workspaces\ActiveWorkspace::clearCache();
        $candidate = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Sixth digital',
            'type' => 'digital',
            'price_cents' => 1000,
        ], $creator, null);
        $candidate->update(['status' => 'pending_approval']);
        $admin = $this->createAdmin();

        $this->stateful()->actingAs($admin)
            ->post("/api/v1/admin/items/{$candidate->id}/approve")
            ->assertUnprocessable()
            ->assertJsonPath('message', "You've reached your {$plan->name} limit of 5 digital products.");

        $this->assertSame('pending_approval', $candidate->fresh()->status);
    }

    public function testFreePublishedCourseLimitIsTwo(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_courses' => 2,
            'course_creation_enabled' => true,
        ])]);

        foreach (range(1, 2) as $number) {
            $product = $this->createQuotaProduct($creator, $workspace, [
                'title' => "Published course {$number}",
                'type' => 'course',
                'status' => 'approved',
            ]);
            \App\Courses\Models\Course::query()->create([
                'digital_product_id' => $product->id,
                'published_at' => now(),
            ]);
        }

        $this->actingAs($creator);
        \Common\Workspaces\ActiveWorkspace::clearCache();
        $candidate = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Third course',
            'type' => 'course',
            'price_cents' => 1000,
            'file_ids' => [],
        ], $creator, null);
        $candidate->update(['status' => 'approved']);

        try {
            app(\App\Courses\Services\CourseService::class)->publish($candidate->course, $creator);
            $this->fail('A third published course must exceed the Free limit.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $exception) {
            $this->assertSame(422, $exception->getStatusCode());
            $this->assertStringContainsString('limit of 2 courses', $exception->getMessage());
        }

        $this->assertNull($candidate->course->fresh()->published_at);
        $this->assertSame('approved', $candidate->fresh()->status);
    }

    private function subscribeCreatorToUnlimitedPro(User $creator): void
    {
        $pro = Product::query()->create([
            'name' => 'Quota Pro',
            'uuid' => Str::uuid(),
            'free' => false,
            'position' => 4,
            'storefront_benefits' => [
                'max_products' => null,
                'max_free_products' => null,
                'max_paid_products' => null,
                'max_courses' => null,
                'course_creation_enabled' => true,
            ],
        ]);
        $price = \Common\Billing\Models\Price::query()->create([
            'product_id' => $pro->id,
            'amount' => 5000,
            'currency' => 'ETB',
            'interval' => 'month',
            'interval_count' => 1,
        ]);
        \Common\Billing\Subscription::query()->create([
            'user_id' => $creator->id,
            'product_id' => $pro->id,
            'price_id' => $price->id,
            'gateway_name' => 'none',
            'gateway_status' => 'active',
            'renews_at' => now()->addDays(30),
            'ends_at' => null,
        ]);
    }

    private function createPublishedProItems(User $creator, Workspace $workspace): void
    {
        foreach (range(1, 6) as $number) {
            $this->createQuotaProduct($creator, $workspace, [
                'title' => "Pro digital {$number}",
                'type' => 'digital',
                'price_cents' => 1000,
                'status' => 'approved',
            ]);
        }
        foreach (range(1, 3) as $number) {
            $product = $this->createQuotaProduct($creator, $workspace, [
                'title' => "Pro course {$number}",
                'type' => 'course',
                'status' => 'approved',
            ]);
            \App\Courses\Models\Course::query()->create([
                'digital_product_id' => $product->id,
                'published_at' => now(),
            ]);
        }

    }

    public function testProCanPublishUnlimitedItemsButHasTheConfiguredDraftCap(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        $this->subscribeCreatorToUnlimitedPro($creator);
        config(['store.max_draft_products' => 2]);

        $this->createPublishedProItems($creator, $workspace);

        $this->actingAs($creator);
        \Common\Workspaces\ActiveWorkspace::clearCache();
        $candidate = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Pro seventh product',
            'type' => 'digital',
            'price_cents' => 1000,
        ], $creator, null);
        $candidate->update(['status' => 'pending_approval']);
        $admin = $this->createAdmin();
        \Illuminate\Support\Facades\Notification::fake();
        $this->stateful()->actingAs($admin)
            ->post("/api/v1/admin/items/{$candidate->id}/approve")
            ->assertOk();

        $this->actingAs($creator);
        \Common\Workspaces\ActiveWorkspace::clearCache();
        $newCourse = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Pro fourth course',
            'type' => 'course',
            'price_cents' => 1000,
            'file_ids' => [],
        ], $creator, null);
        $newCourse->update(['status' => 'approved']);
        app(\App\Courses\Services\CourseService::class)->publish($newCourse->course, $creator);

        $firstDraft = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Pro draft one',
            'type' => 'digital',
            'price_cents' => 1000,
        ], $creator, null);
        $secondDraft = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Pro draft two',
            'type' => 'digital',
            'price_cents' => 1000,
        ], $creator, null);

        try {
            app(\App\Storefront\DigitalProductMutationService::class)->create([
                'title' => 'Pro draft three',
                'type' => 'digital',
                'price_cents' => 1000,
            ], $creator, null);
            $this->fail('Pro drafts must still respect the configured bound.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $exception) {
            $this->assertSame(422, $exception->getStatusCode());
            $this->assertStringContainsString('limit of 2 drafts', $exception->getMessage());
        }

        $this->assertSame('approved', $candidate->fresh()->status);
        $this->assertNotNull($newCourse->course->fresh()->published_at);
        $this->assertSame('draft', $firstDraft->fresh()->status);
        $this->assertSame('draft', $secondDraft->fresh()->status);
        \Illuminate\Support\Facades\Notification::assertSentTo(
            $creator,
            \App\Storefront\Notifications\ProductModerationNotification::class,
        );
    }

    private function createQuotaProduct(User $creator, Workspace $workspace, array $attributes): DigitalProduct
    {
        return DigitalProduct::query()->create(array_merge([
            'uuid' => Str::uuid(),
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => Str::random(16),
            'price_cents' => 0,
            'currency' => 'ETB',
            'status' => 'draft',
        ], $attributes));
    }

    public function testExplicitUnlimitedSubLimitsDoNotInheritTheDigitalProductCap(): void
    {
        $benefits = \App\Entitlements\Entitlements::normalize([
            'max_products' => 5,
            'max_courses' => null,
            'max_free_products' => null,
        ]);
        $this->assertSame(5, $benefits['max_products']);
        $this->assertNull($benefits['max_courses']);
        $this->assertNull($benefits['max_free_products']);
        $this->assertSame(5, $benefits['max_paid_products']);
    }

    public function testDirectMutationCannotPublishPastCourseQuota(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_courses' => 1,
            'course_creation_enabled' => true,
        ])]);
        $this->actingAs($creator);
        \Common\Workspaces\ActiveWorkspace::clearCache();
        $service = app(\App\Storefront\DigitalProductMutationService::class);
        $payload = ['title' => 'Quota course', 'type' => 'course', 'price_cents' => 1000, 'file_ids' => []];
        $publishedCourse = $service->create($payload, $creator, null);
        $publishedCourse->update(['status' => 'approved']);
        $publishedCourse->course->update(['published_at' => now()]);
        $draftCourse = $service->create($payload, $creator, null);
        settings()->save(['product.adding_requires_review' => 0]);

        try {
            app(\App\Courses\Services\CourseService::class)->publish($draftCourse->course, $creator);
            $this->fail('Direct course publication must enforce published-course quotas.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $exception) {
            $this->assertSame(422, $exception->getStatusCode());
        }

        $this->assertSame(2, DigitalProduct::where('workspace_id', $workspace->id)->count());
        $this->assertSame('draft', $draftCourse->fresh()->status);
        $this->assertNull($draftCourse->course->fresh()->published_at);
        $this->assertSame($draftCourse->id, $service->update($draftCourse, ['title' => 'Renamed course'], null)->id);
    }

}
