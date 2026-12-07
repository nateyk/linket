<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const TITLE = 'Sell with confidence. Get paid with Chapa.';

    private const DESCRIPTION = 'Accept payments for eligible digital products through Chapa, manage confirmed orders, and track your earnings from one dashboard.';

    private const FEATURES = [
        ['icon' => 'settings', 'title' => 'Secure checkout', 'description' => 'Give customers a simple, hosted payment experience through Chapa.'],
        ['icon' => 'insights', 'title' => 'Verified purchases', 'description' => 'Unlock paid digital products after payment confirmation.'],
        ['icon' => 'stores', 'title' => 'Manage your earnings', 'description' => 'Request withdrawals of eligible earnings and track approval and verified settlement status.'],
    ];

    public function up(): void
    {
        $updated = DB::transaction(function (): bool {
            $setting = DB::table('settings')->where('name', 'landingPage')->lockForUpdate();
            $value = $setting->value('value');
            $page = is_string($value) ? json_decode($value) : null;

            if (! is_array($page->sections ?? null)) {
                return false;
            }

            $changed = false;
            foreach ($page->sections as $section) {
                if ($this->isLegacyPaymentSection($section)) {
                    $this->updatePaymentSection($section);
                    $changed = true;
                }
            }

            if ($changed) {
                $setting->update(['value' => json_encode($page, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
            }

            return $changed;
        });

        if ($updated) {
            Cache::forget('settings.public');
        }
    }

    private function isLegacyPaymentSection(mixed $section): bool
    {
        if (! $section instanceof stdClass || ($section->name ?? null) !== 'feature-with-screenshot') {
            return false;
        }

        $title = $section->title ?? '';
        $description = (string) ($section->description ?? '');

        return $title === 'Your sales. Your customers. Your money.'
            || ($title === 'A clearer path from checkout to confirmed orders.'
                && str_contains($description, 'Eligible customers use Chapa checkout.'))
            || str_contains(strtolower($description), 'verify.et');
    }

    private function updatePaymentSection(stdClass $section): void
    {
        $section->title = self::TITLE;
        $section->badge = 'Payments built for Ethiopian creators';
        $section->description = self::DESCRIPTION;
        $section->features = self::FEATURES;
        $section->presentation = 'creator';
        $section->mediaVariant = 'checkout';

        if (($section->image->src ?? null) === 'images/landing/creator-checkout.svg') {
            $section->imageAlt = 'Illustrative Chapa checkout, payment confirmation and withdrawal request flow';
        }
    }

    public function down(): void
    {
        // Do not restore obsolete payment claims or overwrite later editor changes.
    }
};
