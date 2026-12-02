<?php

namespace Tests\Feature;

use App\Core\Seo\ProductMetadata;
use App\Core\Seo\ProductSearchOverrides;
use App\Storefront\Models\DigitalProduct;
use Common\Permissions\Models\Permission;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Actions\CreateWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\Support\CreatorProfileFixtures;
use Tests\TestCase;

class ProductSearchOverridesTest extends TestCase
{
    use CreatorProfileFixtures;
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        \Common\Settings\Models\Setting::query()->where('name', 'product.updating_requires_review')->delete();
        settings()->loadSettings();
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function test_reviewed_search_text_is_not_published_until_approval_and_reverts_on_rejection(): void
    {
        settings()->save(['product.updating_requires_review' => 1]);
        [$owner, $store, $product] = $this->catalog();
        $admin = $this->createUser();
        $admin->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'admin']));
        $product->update(['seo_title' => 'Approved title', 'seo_description' => 'Approved description']);

        $this->stateful()->actingAs($owner)->putJson("/api/v1/items/{$product->id}", [
            ...$this->payload($product),
            'seo_noindex' => true,
            'seo_title' => 'Edited title',
            'seo_description' => 'Edited description',
        ])->assertOk()->assertJsonPath('data.seo_title', 'Edited title');

        $this->assertFalse(ProductSearchOverrides::noindex($product->fresh()));
        $this->assertSame('Approved title', ProductSearchOverrides::published($product->fresh())['seo_title']);
        $this->assertSame('Approved description', ProductSearchOverrides::published($product->fresh())['seo_description']);
        $this->assertSame('Approved title', $product->fresh()->pending_review_snapshot['seo_title']);
        $this->app['auth']->forgetGuards();
        $this->app['auth']->shouldUse('web');
        $this->flushSession();
        ActiveWorkspace::clearCache();
        $this->get("/{$store->back_half}/products/{$product->id}?_escaped_fragment_=")
            ->assertOk()->assertSee('<title>Approved title</title>', false)
            ->assertDontSee('Edited title');

        $this->stateful()->actingAs($admin)->postJson("/api/v1/admin/items/{$product->id}/approve")->assertOk();
        $this->assertSame('Edited title', ProductSearchOverrides::published($product->fresh())['seo_title']);
        $this->app['auth']->forgetGuards();
        $this->app['auth']->shouldUse('web');
        $this->flushSession();
        ActiveWorkspace::clearCache();
        $this->get("/{$store->back_half}/products/{$product->id}?_escaped_fragment_=")
            ->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertSee('<title>Edited title</title>', false);
        $this->get("/{$store->back_half}/products/{$product->id}")
            ->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow');

        $this->stateful()->actingAs($owner)->putJson("/api/v1/items/{$product->id}", [
            ...$this->payload($product),
            'seo_noindex' => false,
            'seo_title' => null,
            'seo_description' => null,
        ])->assertOk();
        $this->stateful()->actingAs($admin)->postJson("/api/v1/admin/items/{$product->id}/reject", [
            'reason' => 'Keep approved copy',
        ])->assertOk();
        $this->assertTrue(ProductSearchOverrides::noindex($product->fresh()));
        $this->assertSame('Edited title', $product->fresh()->seo_title);
        $this->assertSame('Edited description', $product->fresh()->seo_description);
    }

    public function test_owner_validation_preservation_and_explicit_clear(): void
    {
        settings()->save(['product.updating_requires_review' => 0]);
        [$owner, $store, $product] = $this->catalog();
        $product->update(['seo_title' => 'Original search title']);
        $other = $this->createUser();
        (new CreateWorkspace())->createPersonalWorkspace($other);
        ActiveWorkspace::clearCache();

        $this->stateful()->actingAs($other)->putJson("/api/v1/items/{$product->id}", [
            ...$this->payload($product),
            'seo_title' => 'Unauthorized edit',
        ])->assertForbidden();

        ActiveWorkspace::clearCache();
        $this->stateful()->actingAs($owner)->putJson("/api/v1/items/{$product->id}", [
            ...$this->payload($product),
            'seo_title' => str_repeat('a', 81),
            'seo_description' => str_repeat('b', 161),
        ])->assertJsonValidationErrors(['seo_title', 'seo_description']);

        $this->stateful()->putJson("/api/v1/items/{$product->id}", $this->payload($product))->assertOk();
        $this->assertSame('Original search title', $product->fresh()->seo_title);

        $this->stateful()->putJson("/api/v1/items/{$product->id}", [
            ...$this->payload($product),
            'seo_title' => null,
        ])->assertOk();
        $this->assertNull($product->fresh()->seo_title);
        $fileIds = $product->files()->pluck('file_entries.id')->all();
        $product->update(['status' => 'draft', 'seo_title' => 'Draft title']);
        $this->stateful()->putJson("/api/v1/items/{$product->id}/draft", ['seo_title' => null])->assertOk();
        $this->assertNull($product->fresh()->seo_title);
        $this->assertSame($fileIds, $product->fresh()->files()->pluck('file_entries.id')->all());
    }

    public function test_course_updates_use_the_same_validated_search_fields(): void
    {
        [$owner, $store, $product] = $this->catalog();
        $product->update(['type' => 'course', 'status' => 'draft']);
        $course = \App\Courses\Models\Course::query()->create([
            'digital_product_id' => $product->id,
            'instructor_user_id' => $owner->id,
        ]);

        $this->stateful()->actingAs($owner)->putJson("/api/v1/courses/{$course->id}", [
            'seo_noindex' => true,
            'seo_title' => 'Course search title',
            'seo_description' => 'Course search description',
        ])->assertOk();
        $this->assertSame('Course search title', $product->fresh()->seo_title);
        $this->assertSame('Course search description', $product->fresh()->seo_description);
        $this->stateful()->actingAs($owner)->getJson("/api/v1/courses/{$course->id}")
            ->assertOk()
            ->assertJsonPath('data.product.seo_noindex', true)
            ->assertJsonPath('data.product.seo_title', 'Course search title')
            ->assertJsonPath('data.product.seo_description', 'Course search description');
        $guestRequest = \Illuminate\Http\Request::create('/');
        $guest = (new \App\Courses\Resources\CourseResource($course->fresh()->load('product.cover')))->resolve($guestRequest);
        $this->assertArrayNotHasKey('seo_title', $guest['product']);
        $this->assertArrayNotHasKey('seo_description', $guest['product']);
        $this->stateful()->putJson("/api/v1/courses/{$course->id}", [
            'seo_title' => str_repeat('x', 81),
        ])->assertJsonValidationErrors('seo_title');
    }

    public function test_search_overrides_only_change_head_metadata_with_safe_fallbacks(): void
    {
        $data = [
            'biolink' => ['name' => 'Creator', 'back_half' => 'creator'],
            'product' => [
                'id' => 42,
                'title' => 'Actual guide',
                'description' => '<p>Actual description</p>',
                'seo_title' => '<b>Search title</b>',
                'seo_description' => 'Search description & details',
            ],
        ];
        $meta = app(ProductMetadata::class)->resolve($data);
        $this->assertSame('Search title', $meta['title']);
        $this->assertSame('Search description & details', $meta['description']);
        $this->assertSame('Actual guide', $meta['schema']['name']);
        $this->assertSame('Actual description', $meta['schema']['description']);
        $html = view('seo.digital-product.seo-tags', compact('data'))->render();
        $this->assertStringContainsString('content="Search description &amp; details"', $html);

        $data['product']['seo_title'] = ' ';
        $data['product']['seo_description'] = '<b></b>';
        $meta = app(ProductMetadata::class)->resolve($data);
        $this->assertSame('Actual guide - Creator', $meta['title']);
        $this->assertSame('Actual description', $meta['description']);
    }

    private function catalog(): array
    {
        $owner = $this->createUser();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($owner);
        $store = $this->createBiolink([
            'user_id' => $owner->id,
            'workspace_id' => $workspace->id,
        ]);
        $product = $this->createDigitalProduct($owner, $workspace, 'approved');
        $product->update(['type' => 'digital', 'approved_at' => now()]);
        $product->biolinks()->attach($store->id);
        ActiveWorkspace::clearCache();

        return [$owner, $store, $product];
    }

    private function payload(DigitalProduct $product): array
    {
        return [
            'title' => $product->title,
            'price_cents' => $product->price_cents,
            'currency' => 'ETB',
            'file_ids' => $product->files()->pluck('file_entries.id')->all(),
            'biolink_ids' => $product->biolinks()->pluck('biolinks.id')->all(),
        ];
    }

    private function stateful(): static
    {
        $token = 'test-csrf-token';
        $this->flushSession();

        return $this->withSession(['_token' => $token])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $token);
    }
}
