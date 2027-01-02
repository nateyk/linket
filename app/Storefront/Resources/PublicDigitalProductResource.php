<?php

namespace App\Storefront\Resources;

use App\Storefront\Models\DigitalProduct;
use App\Storefront\ProductSampleUrl;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin DigitalProduct
 */
class PublicDigitalProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $isCourse = ($this->type ?? 'digital') === 'course';
        $snapshot = $this->pending_review_snapshot;
        $title = is_array($snapshot) ? ($snapshot['title'] ?? $this->title) : $this->title;
        $description = is_array($snapshot) && array_key_exists('description', $snapshot)
            ? $snapshot['description'] : $this->description;
        [$chaptersCount, $lessonsCount, $courseId] = $this->resolveCourseDetails($isCourse);

        $chapaEnabled = app(\App\Payments\Chapa\LinketChapaManager::class)->isEnabled();
        $availability = app(\App\Storefront\Services\CheckoutAvailability::class);

        $blocker = $this->resolveCheckoutBlocker($availability, $chapaEnabled);

        return [
            'id' => $this->id,
            'title' => $title,
            'description' => $description,
            ...\App\Core\Seo\ProductSearchOverrides::published($this->resource),
            'learning_outcomes' => $this->learning_outcomes,
            'price_cents' => $this->price_cents,
            'currency' => $this->currency,
            'can_buy' => ! $blocker,
            'checkout_blocker' => $blocker,
            'payment_mode' => $this->price_cents === 0 ? 'free' : ($chapaEnabled ? 'chapa' : 'unavailable'),
            'type' => $this->type ?? 'digital',
            'telegram_duration_days' => $this->when($this->resource->isTelegramAccess(), fn () => $this->telegramDuration()),
            'is_course' => $isCourse,
            'course_id' => $courseId,
            'files_count' => $this->whenCounted('files'),
            'chapters_count' => $chaptersCount,
            'lessons_count' => $lessonsCount,
            'cover' => $this->whenLoaded('cover', fn() => $this->cover ? [
                'url' => $this->cover->url,
            ] : null),
            'creator' => $this->whenLoaded('creator', fn() => [
                'name' => $this->creator->name,
                'verified' => settings('kyc.enabled', false)
                    ? $this->creator->isKycVerified()
                    : $this->creator->email_verified_at !== null,
            ]),
            'samples' => $this->publicSamples(),
        ];
    }

    private function telegramDuration(): ?int
    {
        $offer = $this->resource->relationLoaded('telegramOffer')
            ? $this->resource->telegramOffer : $this->resource->telegramOffer()->first();

        return $offer?->duration_days;
    }

    /** @return array{0: ?int, 1: ?int, 2: ?int} */
    private function resolveCourseDetails(bool $isCourse): array
    {
        if (! $isCourse || ! $this->relationLoaded('course') || ! $this->course) {
            return [null, null, null];
        }

        $chaptersCount = $this->course->chapters_count
            ?? $this->course->chapters()->count();
        $lessonsCount = $this->course->lessons_count
            ?? \App\Courses\Models\Lesson::where('course_id', $this->course->id)->where('status', 'published')->count();

        return [$chaptersCount, $lessonsCount, $this->course->id];
    }

    private function resolveCheckoutBlocker(
        \App\Storefront\Services\CheckoutAvailability $availability,
        bool $chapaAvailable,
    ): ?string {
        if ($this->price_cents <= 0) {
            return null;
        }

        $blocker = $availability->creatorBlocker($this->creator, $this->workspace_id);
        if ($blocker !== null) {
            return $blocker;
        }

        if (strtoupper($this->currency) !== 'ETB') {
            return 'unsupported_currency';
        }

        return $chapaAvailable ? null : 'checkout_unavailable';
    }

    /**
     * Playable preview metadata only. Paid file ids, names, and paths are
     * never included. URLs are short-lived and checked again at stream time.
     *
     * @return list<array{id: int, title: ?string, kind: string, position: int, duration_ms: ?int, url: string}>
     */
    private function publicSamples(): array
    {
        $store = request()->attributes->get('publicStore') ?? request()->route('biolink');
        if (!$store) {
            return [];
        }

        $samples = $this->resource->relationLoaded('samples')
            ? $this->samples
            : $this->samples()->orderBy('position')->get();

        return $samples->map(fn ($sample): array => [
            'id' => $sample->id,
            'title' => $sample->title,
            'kind' => $sample->kind,
            'position' => (int) $sample->position,
            'duration_ms' => $sample->duration_ms === null ? null : (int) $sample->duration_ms,
            'url' => ProductSampleUrl::temporary($store, $this->resource, $sample),
        ])->values()->all();
    }
}
