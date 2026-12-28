<?php

namespace App\Following\Services;

use App\Models\User;
use App\Stores\Models\Store;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CreatorFollowingService
{
    public function status(Store $store, ?User $viewer = null): array
    {
        $this->assertEligible($store);

        return $this->payload(
            $store,
            $viewer ? $store->isFollowedBy($viewer) : false,
        );
    }

    public function follow(User $viewer, Store $store): array
    {
        $this->assertEligible($store);
        abort_if(
            (int) $store->user_id === (int) $viewer->id,
            422,
            __('You cannot follow your own storefront.'),
        );

        try {
            DB::transaction(function () use ($viewer, $store): void {
                $viewer->follow($store);
            });
        } catch (QueryException $exception) {
            // The unique key makes concurrent retries idempotent. A duplicate
            // created by a race is already the desired final state.
            if (! Str::contains($exception->getMessage(), ['Duplicate entry', 'UNIQUE'])) {
                throw $exception;
            }
        }

        return $this->status($store->fresh(), $viewer);
    }

    public function unfollow(User $viewer, Store $store): array
    {
        $this->assertEligible($store);

        DB::transaction(function () use ($viewer, $store): void {
            $viewer->unfollow($store);
        });

        return $this->status($store->fresh(), $viewer);
    }

    private function assertEligible(Store $store): void
    {
        abort_unless($store->isCreatorProfile(), 404);
        abort_unless($store->user_id, 404);
    }

    private function payload(Store $store, bool $following): array
    {
        return [
            'store_id' => (int) $store->getKey(),
            'following' => $following,
            'followers_count' => (int) $store->creatorFollowers()->count(),
        ];
    }
}
