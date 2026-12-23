<?php

namespace App\Analytics;

use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use LogicException;

final class CreatorPublicationConversions
{
    public const EVENT = 'first_product_published';

    public function measurementId(): ?string
    {
        $id = settings('analytics.tracking_code');

        return is_string($id) && preg_match('/^G-[A-Z0-9]+$/', $id) ? $id : null;
    }

    public function consent(int $userId, ?string $clientId): ?string
    {
        return DB::transaction(function () use ($userId, $clientId): ?string {
            User::query()->whereKey($userId)->lockForUpdate()->firstOrFail();
            $measurementId = $clientId ? $this->measurementId() : null;
            if (!$measurementId) {
                DB::table('creator_conversion_consents')->where('user_id', $userId)->delete();
                DB::table('creator_publication_authorizations')->where('user_id', $userId)->delete();
                DB::table('creator_conversion_events')->where('user_id', $userId)
                    ->whereIn('status', ['pending', 'sending'])
                    ->update(['status' => 'cancelled', 'processed_at' => now()]);
                return null;
            }

            $token = Str::random(64);
            DB::table('creator_publication_authorizations')->where('user_id', $userId)->delete();
            DB::table('creator_conversion_events')->where('user_id', $userId)
                ->whereIn('status', ['pending', 'sending'])
                ->update(['status' => 'cancelled', 'processed_at' => now()]);
            DB::table('creator_conversion_consents')->updateOrInsert(
                ['user_id' => $userId],
                ['grant_hash' => hash('sha256', $token), 'client_id' => Crypt::encryptString($clientId), 'measurement_id' => $measurementId,
                    'expires_at' => now()->addDays(180), 'created_at' => now(), 'updated_at' => now()],
            );

            return $token;
        }, 3);
    }

    // Bind a submission to the browser that explicitly granted consent.
    // Approval may happen later on a different device.
    public function authorizeSubmission(DigitalProduct $product): void
    {
        User::query()->whereKey($product->user_id)->lockForUpdate()->firstOrFail();
        DB::table('creator_publication_authorizations')->where('product_id', $product->id)->delete();
        $request = request();
        $token = $request->cookie('creator_conversion_grant');
        if (!$this->hasBrowserGrant($product, $token)) {
            return;
        }

        $hash = hash('sha256', $token);
        $valid = DB::table('creator_conversion_consents')->where('user_id', $product->user_id)
            ->where('grant_hash', $hash)->where('expires_at', '>', now())->exists();
        if ($valid) {
            DB::table('creator_publication_authorizations')->insert([
                'product_id' => $product->id, 'user_id' => $product->user_id,
                'grant_hash' => $hash, 'created_at' => now(),
            ]);
        }
    }

    private function hasBrowserGrant(DigitalProduct $product, mixed $token): bool
    {
        $request = request();
        if ((int) $request->user()?->id !== (int) $product->user_id) {
            return false;
        }
        if ($request->cookie('linket_analytics_consent') !== 'granted') {
            return false;
        }
        if ($request->header('Sec-GPC') === '1') {
            return false;
        }
        return is_string($token) && $token !== '';
    }

    public function recordMutation(DigitalProduct $product, ?User $actor): void
    {
        if ($this->shouldAuthorizeMutation($product, $actor)) {
            $this->authorizeSubmission($product);
        }
        $this->recordListing($product);
    }

    private function shouldAuthorizeMutation(DigitalProduct $product, ?User $actor): bool
    {
        if (!$actor) {
            return false;
        }
        if ($product->status !== 'approved') {
            return false;
        }
        return $product->first_listed_at === null;
    }

    // Called inside the product transition transaction, while the creator is locked.
    public function recordListing(DigitalProduct $product): void
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Record listings within the product transaction.');
        }

        if ($product->first_listed_at !== null) {
            return;
        }

        // Serialize consent changes and simultaneous listings by the same creator.
        User::query()->whereKey($product->user_id)->lockForUpdate()->firstOrFail();
        $listed = DigitalProduct::query()->publiclyListed()->whereKey($product->id)->exists();
        if (!$listed || DB::table('digital_products')->where('id', $product->id)->value('first_listed_at') !== null) {
            return;
        }

        DB::table('digital_products')->where('id', $product->id)->update(['first_listed_at' => now()]);
        $first = DB::table('creator_first_listings')->insertOrIgnore([
            'user_id' => $product->user_id, 'listed_at' => now(),
        ]);
        if (!$first) {
            DB::table('creator_publication_authorizations')->where('product_id', $product->id)->delete();
            return;
        }

        $authorization = DB::table('creator_publication_authorizations')->where('product_id', $product->id)->first();
        $consent = $authorization ? DB::table('creator_conversion_consents')->where('user_id', $product->user_id)
            ->where('grant_hash', $authorization->grant_hash)->whereNotNull('client_id')
            ->where('expires_at', '>', now())->first() : null;
        DB::table('creator_publication_authorizations')->where('product_id', $product->id)->delete();
        if (!$consent) {
            return;
        }

        DB::table('creator_conversion_events')->insertOrIgnore([
            'user_id' => $product->user_id, 'event_name' => self::EVENT,
            'status' => 'pending', 'occurred_at' => now(),
        ]);
    }
}
