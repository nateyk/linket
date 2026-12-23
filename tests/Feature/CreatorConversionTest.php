<?php

namespace Tests\Feature;

use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use Common\Files\FileEntry;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class CreatorConversionTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function test_only_owned_publicly_listed_first_products_are_reported(): void
    {
        $creator = User::factory()->create();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $other = User::factory()->create();
        $otherWorkspace = (new CreateWorkspace())->createPersonalWorkspace($other);
        $file = FileEntry::query()->create([
            'name' => 'guide.pdf', 'file_name' => 'guide.pdf', 'mime' => 'application/pdf',
            'extension' => 'pdf', 'file_size' => 1024, 'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
        $make = fn ($user, $space, $status, $approvedAt = null) => DigitalProduct::query()->create([
            'user_id' => $user->id, 'workspace_id' => $space->id, 'title' => 'Test guide',
            'type' => 'digital', 'price_cents' => 1000, 'currency' => 'ETB',
            'status' => $status, 'approved_at' => $approvedAt,
        ]);
        $first = $make($creator, $workspace, 'approved', now()->subDay());
        $second = $make($creator, $workspace, 'approved', now());
        $pending = $make($creator, $workspace, 'pending_approval');
        $draft = $make($creator, $workspace, 'draft');
        $foreign = $make($other, $otherWorkspace, 'approved', now());
        $first->files()->attach($file->id);
        $second->files()->attach($file->id);

        $this->postJson('/api/v1/creator-conversion/product-status', ['product_ids' => [$first->id]])
            ->assertUnauthorized();
        $response = $this->actingAs($creator)->withHeader('Origin', config('app.url'))->postJson('/api/v1/creator-conversion/product-status', [
            'product_ids' => [$first->id, $second->id, $pending->id, $draft->id, $foreign->id],
        ])->assertOk();
        $response->assertJsonPath('statuses.'.$first->id, 'first')
            ->assertJsonPath('statuses.'.$second->id, 'other')
            ->assertJsonPath('statuses.'.$pending->id, 'pending')
            ->assertJsonPath('statuses.'.$draft->id, 'other')
            ->assertJsonMissingPath('statuses.'.$foreign->id);
        $this->postJson('/api/v1/creator-conversion/product-status', ['product_ids' => [0]])
            ->assertUnprocessable();
    }
}
