<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Payments\Chapa\ChapaMerchantProfiles;
use App\Payments\Chapa\ChapaProfileField;
use App\Payments\Chapa\ChapaProfileMode;
use App\Payments\Chapa\LinketChapaManager;
use App\Storefront\Models\StorefrontPayoutIntent;
use RuntimeException;

/** Bind a dispatched reference to its actual credential without storing the key. */
final class ChapaPayoutMerchantContext
{
    public function bindForDispatch(StorefrontPayoutIntent $intent, string $secret): void
    {
        $mode = ChapaProfileMode::tryFrom(ChapaMerchantProfiles::modeForSecret($secret));
        if ($mode === null) {
            throw new RuntimeException('Chapa payout merchant profile is not configured.');
        }

        $updated = StorefrontPayoutIntent::query()->whereKey($intent->id)
            ->where('status', StorefrontPayoutIntent::STATUS_SUBMITTED)
            ->whereNull('merchant_mode')->whereNull('merchant_key_fingerprint')
            ->update([
                'merchant_mode' => $mode->value,
                'merchant_key_fingerprint' => hash('sha256', $secret),
            ]);

        if ($updated !== 1) {
            throw new RuntimeException('Payout merchant context is already bound or not eligible for dispatch.');
        }
    }

    public function matchesActiveMerchant(StorefrontPayoutIntent $intent): bool
    {
        if ($intent->merchant_mode === null && $intent->merchant_key_fingerprint === null) {
            return true; // Legacy in-flight transfer.
        }

        $secret = app(LinketChapaManager::class)->platformSecret();

        return $intent->merchant_mode === ChapaMerchantProfiles::modeForSecret($secret)
            && hash_equals((string) $intent->merchant_key_fingerprint, hash('sha256', $secret));
    }

    public function verificationSecret(StorefrontPayoutIntent $intent): string
    {
        // Pre-deployment intents, including in-flight transfers, retain the
        // existing lookup behavior. Never infer/backfill their origin from the active mode.
        if ($intent->merchant_mode === null && $intent->merchant_key_fingerprint === null) {
            return app(LinketChapaManager::class)->platformSecret();
        }

        $mode = ChapaProfileMode::tryFrom((string) $intent->merchant_mode);
        if ($mode === null) {
            throw new RuntimeException('Payout merchant context is invalid; manual review required.');
        }

        $secret = app(ChapaMerchantProfiles::class)->credential($mode, ChapaProfileField::SecretKey);
        if (ChapaMerchantProfiles::modeForSecret($secret) !== $mode->value
            || !hash_equals((string) $intent->merchant_key_fingerprint, hash('sha256', $secret))) {
            throw new RuntimeException('Original payout merchant credential is unavailable; manual review required.');
        }

        return $secret;
    }
}
