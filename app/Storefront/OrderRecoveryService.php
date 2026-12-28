<?php

namespace App\Storefront;

use App\Storefront\Jobs\SendDigitalProductOrderRecoveryLink;
use App\Storefront\Models\DigitalProductOrderRecovery;
use App\Storefront\Models\DigitalProductOrderRecoveryDelivery;
use App\Storefront\Models\StorefrontOrder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Throwable;

class OrderRecoveryService
{
    public const COOKIE = 'customer_order_portal';

    public function request(string $email, string $ip): void
    {
        $email = $this->normalizeEmail($email);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return;
        }
        $emailHash = $this->emailHash($email);

        if (
            RateLimiter::tooManyAttempts("digital-product-recovery:email:{$emailHash}", 3) ||
            RateLimiter::tooManyAttempts("digital-product-recovery:ip:{$ip}", 10)
        ) {
            return;
        }

        RateLimiter::hit("digital-product-recovery:email:{$emailHash}", 900);
        RateLimiter::hit("digital-product-recovery:ip:{$ip}", 900);

        if (!$this->guestOrdersForEmail($email)->exists()) {
            return;
        }

        $code = (string) random_int(100000, 999999);
        $uuid = (string) Str::uuid();
        $maskedEmail = $this->maskEmail($email);
        [$recovery, $delivery] = DB::transaction(function () use ($email, $emailHash, $maskedEmail, $uuid, $code): array {
            $recovery = DigitalProductOrderRecovery::create([
                'uuid' => $uuid,
                'email' => $email,
                'email_hash' => $emailHash,
                'token_hash' => $this->codeHash($uuid, $code),
                'expires_at' => now()->addMinutes(10),
            ]);

            $recovery->deliveries()->create([
                'email_hash' => $emailHash,
                'masked_email' => $maskedEmail,
                'event' => 'otp_requested',
                'status' => 'accepted',
            ]);
            $delivery = $recovery->deliveries()->create([
                'email_hash' => $emailHash,
                'masked_email' => $maskedEmail,
                'event' => 'otp_email',
                'status' => 'queued',
            ]);

            return [$recovery, $delivery];
        });

        try {
            SendDigitalProductOrderRecoveryLink::dispatch($recovery->id, $code, $delivery->id)->afterCommit();
        } catch (Throwable $exception) {
            DigitalProductOrderRecoveryDelivery::whereKey($delivery->id)
                ->where('status', 'queued')
                ->update(['status' => 'failed', 'failure_code' => 'mail_dispatch_failed']);
            report($exception);
        }
        if (
            app()->environment('testing') && (
                filter_var(env('E2E_CAPTURE_RECOVERY_CODE', false), FILTER_VALIDATE_BOOL) ||
                filter_var(env('LINKET_ISOLATED_E2E', false), FILTER_VALIDATE_BOOL)
            )
        ) {
            $path = storage_path('app/e2e/last-recovery-code.json');
            if (! is_dir(dirname($path))) {
                mkdir(dirname($path), 0775, true);
            }
            file_put_contents($path, json_encode([
                'email' => $email,
                'code' => $code,
                'expires_at' => $recovery->expires_at?->toIso8601String(),
            ], JSON_UNESCAPED_SLASHES)."\n");
        }
        Log::info('store.order.otp.requested', [
            'recovery_id' => $recovery->id,
            'email_hash' => $emailHash,
            'masked_email' => $maskedEmail,
        ]);
    }

    public function verifyCode(string $email, string $code): ?array
    {
        $email = $this->normalizeEmail($email);
        $emailHash = $this->emailHash($email);

        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || !preg_match('/^[0-9]{6}$/D', $code)) {
            return null;
        }

        return DB::transaction(function () use ($emailHash, $code): ?array {
            $recovery = DigitalProductOrderRecovery::query()
                ->where('email_hash', $emailHash)
                ->latest('id')
                ->lockForUpdate()
                ->first();

            if (!$recovery || $recovery->expires_at->isPast() || $recovery->redeemed_at) {
                return null;
            }

            $key = "customer-order-otp:attempts:{$recovery->uuid}";
            if (RateLimiter::tooManyAttempts($key, 5)) {
                return null;
            }

            // Keep in-flight challenges issued before deployment usable until they expire.
            if (
                !hash_equals($recovery->token_hash, $this->codeHash($recovery->uuid, $code)) &&
                !hash_equals($recovery->token_hash, hash('sha256', "{$emailHash}.{$code}"))
            ) {
                RateLimiter::hit($key, 600);

                return null;
            }

            RateLimiter::clear($key);
            $sessionToken = Str::random(80);
            $recovery->update([
                'redeemed_at' => now(),
                'session_token_hash' => hash('sha256', $sessionToken),
                'session_expires_at' => now()->addDays(30),
            ]);

            return [$recovery, $sessionToken];
        });
    }

    public function current(Request $request): ?DigitalProductOrderRecovery
    {
        [$uuid, $token] = array_pad(explode('.', (string) $request->cookie(self::COOKIE), 2), 2, null);
        if (!$uuid || !$token) {
            return null;
        }

        $recovery = DigitalProductOrderRecovery::query()->where('uuid', $uuid)->first();
        if (!$recovery || !$recovery->session_expires_at || $recovery->session_expires_at->isPast()) {
            return null;
        }

        return hash_equals((string) $recovery->session_token_hash, hash('sha256', $token)) ? $recovery : null;
    }

    public function paidOrders(DigitalProductOrderRecovery $recovery)
    {
        return $this->guestOrdersForEmail((string) $recovery->email)
            ->with(['product.cover', 'product.course', 'entitlements.file', 'review.ratings'])
            ->latest('paid_at');
    }

    public function guestOrdersForEmail(string $email, bool $paidOnly = true): \Illuminate\Database\Eloquent\Builder
    {
        $email = $this->normalizeEmail($email);

        // A new holder of an old email must not recover an order belonging
        // to a different account. Existing scoped download signatures remain intact.
        return StorefrontOrder::query()
            ->whereRaw('LOWER(TRIM(buyer_email)) = ?', [$email])
            ->when($paidOnly, fn ($query) => $query->where('status', 'paid'))
            ->where(function ($query) use ($email) {
                $query->whereNull('buyer_user_id')->orWhereHas('buyer', fn ($buyer) => $buyer
                    ->whereNotNull('email_verified_at')
                    ->whereRaw('LOWER(TRIM(email)) = ?', [$email]));
            });
    }

    public function emailHash(string $email): string
    {
        return hash('sha256', $this->normalizeEmail($email));
    }

    public function maskEmail(string $email): string
    {
        [$local, $domain] = array_pad(explode('@', $email, 2), 2, '');
        return Str::substr($local, 0, 1) . '***@' . $domain;
    }

    private function normalizeEmail(string $email): string
    {
        return Str::lower(trim($email));
    }

    private function codeHash(string $uuid, string $code): string
    {
        return hash_hmac('sha256', "customer-order-otp:{$uuid}:{$code}", (string) config('app.key'));
    }
}
