<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const TITLE = 'You create. We make selling simpler.';

    private const DESCRIPTION = 'Give your customers a seamless buying experience while you manage orders, deliver digital products, and track your earnings — all with Linket.';

    private const FEATURES = [
        ['icon' => 'settings', 'title' => 'A better buying experience', 'description' => 'Make it easy for customers to purchase directly from your storefront.'],
        ['icon' => 'insights', 'title' => 'Automatic product delivery', 'description' => 'Give customers access to eligible digital purchases after payment confirmation.'],
        ['icon' => 'stores', 'title' => 'Stay on top of your earnings', 'description' => 'Track sales, manage your balance, and follow your withdrawal requests from one place.'],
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
            || $title === 'Sell with confidence. Get paid with Chapa.'
            || ($title === 'A clearer path from checkout to confirmed orders.'
                && str_contains($description, 'Eligible customers use Chapa checkout.'))
            || str_contains(strtolower($description), 'verify.et');
    }

    private function updatePaymentSection(stdClass $section): void
    {
        $section->title = self::TITLE;
        $section->badge = 'Built for your business';
        $section->description = self::DESCRIPTION;
        $section->features = self::FEATURES;
        $section->presentation = 'creator';
        $section->mediaVariant = 'checkout';

        if (($section->image->src ?? null) === 'images/landing/creator-checkout.svg') {
            $section->imageAlt = 'Illustration of Linket order confirmation, digital product access and earnings management';
        }
    }

    public function down(): void
    {
        // Do not restore obsolete payment claims or overwrite later editor changes.
    }
};
