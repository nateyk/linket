<?php

namespace App\Storefront;

use App\Entitlements\Entitlements;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use LogicException;

final class ProductQuota
{
    // Every slot-consuming mutation acquires the same creator row first.
    // The lock must remain held until the product write commits.
    public function lockCreator(int $creatorId): User
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Product quota locks require a transaction.');
        }

        return User::query()->lockForUpdate()->findOrFail($creatorId);
    }

    public function assertMutationAllowed(
        User $creator,
        int $workspaceId,
        array $attributes,
        ?DigitalProduct $existing = null,
    ): void {
        $entitlements = app(Entitlements::class);
        $query = DigitalProduct::query()
            ->where('workspace_id', $workspaceId)
            ->where('user_id', $creator->id)
            ->where('status', '!=', 'archived');
        $isCourse = ($attributes['type'] ?? $existing?->type ?? 'digital') === 'course';
        $sameBucket = $existing !== null
            && $existing->status !== 'archived'
            && $existing->isCourse() === $isCourse;
        $planName = $entitlements->planFor($creator)?->name ?? 'plan';

        if ($isCourse) {
            abort_unless($entitlements->enabled($creator, 'course_creation_enabled'), 403, __('Course creation is not enabled for your plan.'));
            if (!$sameBucket) {
                $this->assertQuota(
                    $query->where('type', 'course'),
                    $entitlements->limit($creator, 'max_courses'),
                    $planName,
                    "You've reached your :plan limit of :count courses.",
                );
            }
            return;
        }

        $query->where(fn (Builder $q) => $q->where('type', '!=', 'course')->orWhereNull('type'));
        if (!$sameBucket) {
            $this->assertQuota(clone $query, $entitlements->limit($creator, 'max_products'), $planName, "You've reached your :plan limit of :count digital products.");
        }

        $isFree = (int) ($attributes['price_cents'] ?? $existing?->price_cents ?? 0) <= 0;
        if ($sameBucket && (($existing->price_cents <= 0) === $isFree)) {
            return;
        }
        $this->assertQuota(
            $query->where('price_cents', $isFree ? '<=' : '>', 0),
            $entitlements->limit($creator, $isFree ? 'max_free_products' : 'max_paid_products'),
            $planName,
            $isFree ? "You've reached your :plan limit of :count free products." : "You've reached your :plan limit of :count paid products.",
        );
    }

    private function assertQuota(Builder $query, ?int $limit, string $planName, string $message): void
    {
        if ($limit === null) {
            return;
        }

        // A locking read sees committed writes even if an outer transaction
        // already established a repeatable-read snapshot.
        abort_if($limit === 0 || $query->limit($limit)->lockForUpdate()->pluck('id')->count() >= $limit, 422, __($message, ['plan' => $planName, 'count' => $limit]));
    }
}
