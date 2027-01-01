<?php

namespace App\Storefront\Resources;

use App\Storefront\Models\DigitalProduct;
use Dedoc\Scramble\Attributes\SchemaName;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin DigitalProduct
 */
#[SchemaName('AdminDigitalProduct')]
class AdminDigitalProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'description' => $this->description === null
                ? null
                : app(\App\Storefront\Actions\SanitizeProductDescription::class)->execute($this->description),
            'seo_title' => $this->seo_title,
            'seo_description' => $this->seo_description,
            'learning_outcomes' => $this->learning_outcomes,
            'type' => $this->type ?? 'digital',
            'is_course' => ($this->type ?? 'digital') === 'course',
            'telegram_access' => $this->when($this->resource->isTelegramAccess(), fn () => app(\App\TelegramAccess\TelegramOfferService::class)->adminTerms($this->resource)),
            'status' => $this->status,
            'rejection_reason' => $this->rejection_reason,
            'review_requested_at' => $this->review_requested_at,
            'has_pending_update' => $this->hasPendingUpdate(),
            'update_reverts_on_rejection' => $this->hasPendingUpdate() && is_array($this->pending_review_snapshot),
            'approved_at' => $this->approved_at,
            'price_cents' => $this->price_cents,
            'currency' => $this->currency,
            'sales_count' => (int) ($this->sales_count ?? 0),
            'reviews_count' => (int) ($this->reviews_count ?? 0),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
            'creator' => $this->whenLoaded('creator', fn () => [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
                'email' => $this->creator->email,
                'username' => $this->creator->username,
            ]),
            'cover' => $this->whenLoaded('cover', fn () => $this->cover ? [
                'id' => $this->cover->id,
                'name' => $this->cover->name,
                'url' => $this->cover->url,
            ] : null),
            'files' => $this->whenLoaded('files', fn () => $this->files->map(fn ($file) => [
                'id' => $file->id,
                'name' => $file->name,
                'file_size' => $file->file_size,
                'extension' => $file->extension,
                'download_path' => "/api/v1/admin/items/{$this->id}/files/{$file->id}",
            ])),
            'stores' => $this->whenLoaded('biolinks', fn () => $this->biolinks->map(fn ($store) => [
                'id' => $store->id,
                'name' => $store->name,
                'short_url' => $store->short_url,
            ])),
            'course' => $this->whenLoaded('course', fn () => $this->course ? [
                'id' => $this->course->id,
                'published_at' => $this->course->published_at,
                'chapters_count' => (int) ($this->course->chapters_count ?? 0),
                'lessons_count' => (int) ($this->course->lessons_count ?? 0),
                'published_lessons_count' => (int) ($this->course->published_lessons_count ?? 0),
            ] : null),
            'history' => $this->whenLoaded('reviewEvents', fn () => $this->reviewEvents->map(fn ($event) => [
                'id' => $event->id,
                'event' => $event->event,
                'actor_role' => $event->actor_role,
                'actor' => $event->actor ? ['id' => $event->actor->id, 'name' => $event->actor->name] : null,
                'from_status' => $event->from_status,
                'to_status' => $event->to_status,
                'reason' => $event->reason,
                'meta' => $event->meta,
                'created_at' => $event->created_at,
            ])),
            'pending_changes' => $this->pendingChanges(),
        ];
    }

    private function pendingChanges(): ?array
    {
        $snapshot = $this->pending_review_snapshot;

        if (!$this->hasPendingUpdate() || !is_array($snapshot)) {
            return null;
        }

        $changes = [];

        $scalar = [
            'title' => __('Title'),
            'description' => __('Description'),
            'seo_title' => __('Search title'),
            'seo_description' => __('Search description'),
            'price_cents' => __('Price'),
            'type' => __('Type'),
        ];

        foreach ($scalar as $field => $label) {
            $before = $snapshot[$field] ?? null;
            $after = $this->{$field};

            if ((string) $before === (string) $after) {
                continue;
            }

            $changes[] = [
                'field' => $field,
                'label' => $label,
                'before' => $this->displayValue($before, $field),
                'after' => $this->displayValue($after, $field),
            ];
        }

        $beforeOutcomes = array_values($snapshot['learning_outcomes'] ?? []);
        $afterOutcomes = array_values($this->learning_outcomes ?? []);
        $this->addCollectionChange($changes, 'learning_outcomes', __('Learning outcomes'), $beforeOutcomes, $afterOutcomes, __('Updated'));

        $beforeCover = $snapshot['cover_file_entry_id'] ?? null;
        $afterCover = $this->cover_file_entry_id;
        if ($beforeCover !== $afterCover) {
            $changes[] = [
                'field' => 'cover',
                'label' => __('Cover image'),
                'before' => $beforeCover === null ? __('None') : __('Attached'),
                'after' => $afterCover === null ? __('Removed') : ($beforeCover === null ? __('Added') : __('Replaced')),
            ];
        }

        // Product files are captured as sorted IDs, not display order. Comparing
        // the set detects replacements without reporting a false reordering.
        if ($this->relationLoaded('files')) {
            $beforeFiles = array_map('intval', $snapshot['file_ids'] ?? []);
            sort($beforeFiles);
            $afterFiles = $this->files->pluck('id')->map(fn ($id): int => (int) $id)->sort()->values()->all();
            $this->addCollectionChange($changes, 'files', __('Files'), $beforeFiles, $afterFiles, __('Replaced'));
        }

        if (array_key_exists('sample_file_ids', $snapshot)) {
            $beforeSamples = array_map('intval', $snapshot['sample_file_ids'] ?? []);
            $afterSamples = $this->resource->samples()->orderBy('position')->pluck('file_entry_id')->map(fn ($id): int => (int) $id)->all();
            $this->addCollectionChange($changes, 'samples', __('Previews'), $beforeSamples, $afterSamples, __('Updated'));
        }

        return $changes === [] ? null : $changes;
    }

    private function addCollectionChange(array &$changes, string $field, string $label, array $before, array $after, string $sameCountLabel): void
    {
        if ($before === $after) {
            return;
        }

        $beforeCount = count($before);
        $afterCount = count($after);
        $changes[] = [
            'field' => $field,
            'label' => $label,
            'before' => (string) $beforeCount,
            'after' => $beforeCount === $afterCount
                ? __(':change (:count)', ['change' => $sameCountLabel, 'count' => $afterCount])
                : (string) $afterCount,
        ];
    }

    private function displayValue(mixed $value, string $field): string
    {
        if ($value === null || $value === '') {
            return '—';
        }

        if ($field === 'price_cents') {
            return number_format(((int) $value) / 100, 2);
        }

        return \Illuminate\Support\Str::limit(trim(strip_tags((string) $value)), 120);
    }
}
