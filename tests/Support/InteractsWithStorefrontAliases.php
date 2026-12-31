<?php

namespace Tests\Support;

use App\Models\User;
use App\Stores\Models\Store;
use Common\Billing\Models\Product;
use Common\Database\Seeders\RolesTableSeeder;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Support\Str;

trait InteractsWithStorefrontAliases
{
    private function seedAliasFreePlan(): void
    {
        $this->seed(RolesTableSeeder::class);
        settings()->save(['billing.enable' => true]);
        if (!Product::where('is_default', true)->exists()) {
            $free = Product::where('free', true)->first() ?? Product::create([
                'name' => 'Free', 'uuid' => Str::uuid(), 'free' => true,
            ]);
            $free->update(['is_default' => true]);
        }
    }

    private function creator(): User
    {
        $token = Str::lower(Str::random(12));
        $creator = User::query()->forceCreate([
            'name' => 'Creator '.$token, 'username' => $token,
            'email' => "{$token}@example.test", 'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        (new CreateWorkspace())->createPersonalWorkspace($creator);
        return $creator;
    }

    private function store(User $creator, int $workspaceId): Store
    {
        return Store::query()->create([
            'back_half' => Str::lower(Str::random(8)), 'name' => 'QA Store '.Str::random(4),
            'user_id' => $creator->id, 'workspace_id' => $workspaceId,
        ]);
    }

    private function asCreator(User $creator): static
    {
        $this->app['auth']->forgetGuards();
        $this->app['auth']->shouldUse('web');
        $this->flushSession();
        ActiveWorkspace::clearCache();
        return $this->withSession(['_token' => 'storefront-alias-token'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'storefront-alias-token')
            ->actingAs($creator->fresh(), 'web');
    }
}
