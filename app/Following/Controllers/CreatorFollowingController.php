<?php

namespace App\Following\Controllers;

use App\Following\Services\CreatorFollowingService;
use App\Models\User;
use App\Stores\Models\Store;
use Common\Core\BaseController;
use Illuminate\Http\Request;

class CreatorFollowingController extends BaseController
{
    public function status(Request $request, Store $store, CreatorFollowingService $following)
    {
        return $this->success(
            $following->status($store, $request->user()),
        );
    }

    public function follow(Request $request, Store $store, CreatorFollowingService $following)
    {
        /** @var User $viewer */
        $viewer = $request->user();

        return $this->success($following->follow($viewer, $store));
    }

    public function unfollow(Request $request, Store $store, CreatorFollowingService $following)
    {
        /** @var User $viewer */
        $viewer = $request->user();

        return $this->success($following->unfollow($viewer, $store));
    }

    public function index(Request $request)
    {
        /** @var User $viewer */
        $viewer = $request->user();
        $perPage = min(max((int) $request->query('per_page', 20), 1), 50);
        $store = new Store();

        $pagination = $viewer
            ->approvedFollowings()
            ->where('followable_type', $store->getMorphClass())
            ->whereIn('followable_id', Store::query()->select('id'))
            ->with([
                'followable' => fn ($query) => $query
                    ->with('user')
                    ->withCount('creatorFollowers'),
            ])
            ->latest('created_at')
            ->paginate($perPage)
            ->through(function ($follow) {
                $store = $follow->followable;

                return [
                    'id' => (int) $store->getKey(),
                    'back_half' => $store->back_half,
                    'name' => $store->name,
                    'profile_config' => $store->profile_config ?? [],
                    'followers_count' => (int) ($store->creator_followers_count ?? 0),
                    'followed_at' => $follow->created_at,
                    'user' => $store->user ? [
                        'id' => (int) $store->user->id,
                        'name' => $store->user->name,
                        'image' => $store->user->image,
                    ] : null,
                ];
            });

        return $this->success(['pagination' => $pagination]);
    }
}
