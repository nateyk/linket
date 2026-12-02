<?php

namespace App\Storefront;

use App\Storefront\Models\DigitalProduct;

final class ApprovedContentSnapshot
{
    /**
     * @return array{
     *     title: string,
     *     description: ?string,
     *     seo_noindex: bool,
     *     seo_title: ?string,
     *     seo_description: ?string,
     *     learning_outcomes: ?array,
     *     price_cents: int,
     *     currency: string,
     *     type: string,
     *     cover_file_entry_id: ?int,
     *     file_ids: array<int, int>,
     *     sample_file_ids: array<int, int>,
     *     sample_titles: array<int|string, ?string>,
     *     sample_durations: array<int|string, ?int>
     * }
     */
    public function capture(DigitalProduct $product): array
    {
        $samples = $product->samples()->orderBy('position')->get();

        return [
            'title' => $product->title,
            'description' => $product->description,
            'seo_noindex' => (bool) $product->seo_noindex,
            'seo_title' => $product->seo_title,
            'seo_description' => $product->seo_description,
            'learning_outcomes' => $product->learning_outcomes,
            'price_cents' => $product->price_cents,
            'currency' => $product->currency,
            'type' => $product->type ?? 'digital',
            'cover_file_entry_id' => $product->cover_file_entry_id,
            'file_ids' => $product->files()->pluck('file_entries.id')->sort()->values()->all(),
            // Order is the buyer-facing track order, so this list is not sorted.
            'sample_file_ids' => $samples->pluck('file_entry_id')->map(fn ($id): int => (int) $id)->all(),
            'sample_titles' => $samples->mapWithKeys(fn ($sample): array => [$sample->file_entry_id => $sample->title])->all(),
            'sample_durations' => $samples->mapWithKeys(fn ($sample): array => [$sample->file_entry_id => $sample->duration_ms])->all(),
        ];
    }

    public function restore(DigitalProduct $product, array $snapshot): void
    {
        $product->update([
            ...$this->contentAttributes($product, $snapshot),
            'status' => 'approved',
            'rejection_reason' => null,
            'review_requested_at' => null,
            'review_requested_by' => null,
            'pending_review_snapshot' => null,
        ]);

        $fileIds = \Common\Files\FileEntry::query()
            ->whereIn('id', $snapshot['file_ids'] ?? [])
            ->where('workspace_id', $product->workspace_id)
            ->pluck('id')
            ->all();
        $product->files()->sync($fileIds);

        if (array_key_exists('sample_file_ids', $snapshot)) {
            app(DigitalProductMutationService::class)->restoreSamples($product, $snapshot);
        }
    }

    private function contentAttributes(DigitalProduct $product, array $snapshot): array
    {
        $nullable = ['description', 'learning_outcomes', 'cover_file_entry_id'];

        return [
            'title' => $snapshot['title'] ?? $product->title,
            'seo_noindex' => (bool) ($snapshot['seo_noindex'] ?? false),
            'seo_title' => $snapshot['seo_title'] ?? null,
            'seo_description' => $snapshot['seo_description'] ?? null,
            'price_cents' => $snapshot['price_cents'] ?? $product->price_cents,
            'currency' => $snapshot['currency'] ?? $product->currency,
            'type' => $snapshot['type'] ?? $product->type,
            ...\Illuminate\Support\Arr::only($snapshot, $nullable),
        ];
    }
}
