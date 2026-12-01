<?php

namespace App\Storefront\Services;

use App\Models\User;
use App\Payments\Chapa\LinketChapaManager;

final class CheckoutAvailability
{
    public function creatorBlocker(User $creator, ?int $workspaceId = null): ?string
    {
        if ($creator->isBanned()) {
            return 'creator_restricted';
        }

        return app(LinketChapaManager::class)->isEnabled()
            ? null
            : 'checkout_unavailable';
    }
}
