<?php

namespace App\CreatorAi\Support;

use App\CreatorAi\Services\CreatorAiAccess;
use App\Models\User;
use App\Payments\Models\PaymentTransaction;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;
use Common\Workspaces\Actions\CreateWorkspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Creates one dedicated verified Pro creator for ChatGPT connection testing.
 * The email and password come from the server environment, never from git.
 */
final class ChatGptProTester
{
    public const REFERENCE = 'LINKET-CHATGPT-TEST-PRO';

    public function seed(): string
    {
        $email = strtolower(trim((string) config('creator_ai.test_pro_email', '')));
        $password = (string) config('creator_ai.test_pro_password', '');

        if ($email === '' || $password === '') {
            return 'skipped';
        }

        if (! filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 12) {
            return 'invalid';
        }

        $product = Product::query()
            ->where('system_key', 'pro')
            ->where('free', false)
            ->where('is_default', false)
            ->first();
        $price = $product
            ? Price::query()->where('product_id', $product->id)->where('currency', 'ETB')->orderByDesc('id')->first()
            : null;

        if (! $product || ! $price) {
            return 'missing_plan';
        }

        return DB::transaction(function () use ($email, $password, $product, $price): string {
            $existing = User::query()->where('email', $email)->first();
            $marker = PaymentTransaction::query()->where('tx_ref', self::REFERENCE)->first();
            $markedCreatorId = $marker
                ? (int) Subscription::query()->whereKey($marker->payable_id)->value('user_id')
                : 0;

            if ($existing && $markedCreatorId !== (int) $existing->id) {
                return 'existing_account';
            }

            $user = $existing ?? new User();
            if (! $existing) {
                $user->name = 'ChatGPT test creator';
                $user->username = $this->username();
                $user->email = $email;
            }
            $user->password = $password;
            $user->email_verified_at ??= now();
            $user->save();

            (new CreateWorkspace())->createPersonalWorkspace($user);

            $subscription = Subscription::query()->firstOrNew([
                'user_id' => $user->id,
                'product_id' => $product->id,
                'gateway_name' => 'chapa',
            ]);
            $subscription->price_id = $price->id;
            $subscription->gateway_status = 'active';
            $subscription->renews_at = now()->addYear();
            $subscription->ends_at = null;
            $subscription->save();

            $transaction = $marker ?? new PaymentTransaction([
                'uuid' => (string) Str::uuid(),
                'tx_ref' => self::REFERENCE,
            ]);
            $transaction->forceFill([
                'gateway' => 'chapa',
                'payable_type' => Subscription::class,
                'payable_id' => $subscription->id,
                'purpose' => 'subscription',
                'amount' => 500,
                'currency' => 'ETB',
                'status' => 'paid',
                'buyer_email' => $email,
                'verified_at' => now()->subDay(),
            ])->save();

            return app(CreatorAiAccess::class)->verifiedPro($user->fresh()) ? 'seeded' : 'unverified';
        });
    }

    private function username(): string
    {
        $base = 'chatgpt-tester';
        $username = $base;
        $suffix = 2;
        while (User::query()->where('username', $username)->exists()) {
            $username = $base.'-'.$suffix;
            $suffix++;
        }

        return $username;
    }
}
