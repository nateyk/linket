<?php

namespace Tests\Support;

use App\Biolinks\Models\Biolink;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use Common\Files\FileEntry;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Support\Str;

trait CreatorProfileFixtures
{
    private function createUser(): User
    {
        $token = Str::lower(Str::random(12));

        return User::query()->forceCreate([
            'name' => 'Creator ' . $token,
            'username' => $token,
            'email' => "{$token}@example.test",
            'password' => bcrypt('password'),
            'image' => 'https://example.test/avatar.jpg',
            'email_verified_at' => now(),
        ]);
    }

    private function createWorkspace(User $owner): Workspace
    {
        $workspace = Workspace::query()->create([
            'name' => 'Creator workspace',
            'owner_id' => $owner->id,
        ]);
        $workspace->members()->create(['user_id' => $owner->id, 'is_owner' => true]);
        ActiveWorkspace::clearCache();

        return $workspace;
    }

    private function createDigitalProduct(
        User $creator,
        Workspace $workspace,
        string $status,
    ): DigitalProduct {
        $product = DigitalProduct::query()->create([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Creator product ' . Str::random(6),
            'price_cents' => 5000,
            'currency' => 'ETB',
            'status' => $status,
        ]);
        $file = FileEntry::query()->create([
            'name' => 'download.pdf',
            'file_name' => Str::random(20),
            'file_size' => 1024,
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'type' => 'file',
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
        $product->files()->attach($file->id);

        return $product;
    }

    private function createLinkImage(
        User $owner,
        Workspace $workspace,
        string $name,
    ): FileEntry {
        return FileEntry::query()->create([
            'name' => $name,
            'file_name' => Str::uuid() . '.jpg',
            'file_size' => 1024,
            'mime' => 'image/jpeg',
            'extension' => 'jpg',
            'type' => 'image',
            'public' => true,
            'upload_type' => 'linkImages',
            'workspace_id' => $workspace->id,
            'owner_id' => $owner->id,
        ]);
    }

    /** @return array<string, mixed> */
    private function validProfilePayload(): array
    {
        return [
            'display_name' => 'Nate Creator',
            'profile_title' => 'Product designer',
            'bio' => 'Independent creator.',
            'about_html' => '<p>I make practical digital products.</p>',
            'available_for_work' => true,
            'skills' => ['Laravel', 'React'],
            'contact_url' => 'creator@example.test',
            'social_links' => ['instagram' => '@creator'],
        ];
    }

    /** @param array<string, mixed> $attributes */
    private function createBiolink(array $attributes): Biolink
    {
        return Biolink::query()->create([
            'name' => 'Creator page ' . Str::random(8),
            'back_half' => Str::random(8),
            ...$attributes,
        ]);
    }
}
