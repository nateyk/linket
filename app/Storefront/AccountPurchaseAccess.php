<?php

namespace App\Storefront;

use App\Models\User;
use App\Storefront\Models\StorefrontOrder;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Account ownership is independent of the selected creator workspace. */
final class AccountPurchaseAccess
{
    public function user(Request $request): User
    {
        $user = $request->user('sanctum') ?? $request->user('web') ?? $request->user();
        abort_unless($user instanceof User, 401);
        abort_if($user->banned_at, 403);
        abort_unless($user->email_verified_at && filled($user->email), 403, __('Verify your account email to access your purchases.'));

        return $user;
    }

    public function claimUnassigned(User $user, bool $verifiedEvent = false): void
    {
        // A registration with confirmation disabled can set email_verified_at
        // without proving mailbox possession. Only the real verification event
        // or an account with confirmation enabled may claim old guest orders.
        if (!$verifiedEvent && !settings('require_email_confirmation')) {
            return;
        }
        DB::transaction(function () use ($user): void {
            $current = User::query()->lockForUpdate()->find($user->id);
            if (!$current?->email_verified_at || blank($current->email)) {
                return;
            }
            $email = strtolower(trim((string) $current->email));
            if (!$this->canClaimEmail($current, $email)) {
                return;
            }
            StorefrontOrder::query()
                ->whereNull('buyer_user_id')
                ->whereRaw('LOWER(TRIM(buyer_email)) = ?', [$email])
                ->whereIn('status', ['paid', 'completed', 'fulfilled'])
                ->update(['buyer_user_id' => $current->id]);
        }, 3);
    }

    private function canClaimEmail(User $user, string $email): bool
    {
        if (User::query()->whereRaw('LOWER(TRIM(email)) = ?', [$email])->count() !== 1) {
            return false;
        }

        $secondaryOwner = User::findBySecondaryEmail($email);
        if ($secondaryOwner && (int) $secondaryOwner->id !== (int) $user->id) {
            return false;
        }

        // Another account's historical order makes the address ambiguous.
        return !StorefrontOrder::query()
            ->whereRaw('LOWER(TRIM(buyer_email)) = ?', [$email])
            ->whereNotNull('buyer_user_id')
            ->where('buyer_user_id', '!=', $user->id)
            ->exists();
    }

    public function orders(User $user, bool $paidOnly = true): Builder
    {
        abort_unless($user->email_verified_at && filled($user->email), 403);
        $this->claimUnassigned($user);

        return StorefrontOrder::query()
            ->where('buyer_user_id', $user->id)
            ->when($paidOnly, fn (Builder $query) => $query->whereIn('status', ['paid', 'completed', 'fulfilled']))
            ->with(['product.cover', 'product.course', 'entitlements.file', 'review.ratings'])
            ->latest('paid_at')
            ->latest('id');
    }
}
