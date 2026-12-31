<?php

namespace App\Stores\Models;

use App\Analytics\Models\TrackedEvent;
use App\Biolinks\Resources\BiolinkResource;
use App\CreatorServices\Models\CreatorService;
use App\Links\Models\Concerns\HasShortUrlAttribute;
use App\Links\Models\Link;
use App\Links\Models\Linkeable;
use App\Links\Models\LinkeableRule;
use App\TrackingPixels\Models\TrackingPixel;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\Tags\Models\Tag;
use Common\Domains\CustomDomain;
use Common\Workspaces\Traits\BelongsToWorkspace;
use Illuminate\Contracts\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\MorphToMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;
use Laravel\Scout\Searchable;
use Overtrue\LaravelFollow\Followable as FollowableRecord;
use Overtrue\LaravelFollow\Traits\Followable;

class Store extends Linkeable
{
    use Searchable,
        HasFactory,
        SoftDeletes,
        Followable,
        HasShortUrlAttribute,
        BelongsToWorkspace;

    const MODEL_TYPE = 'store';
    const BUILDER_MODE_LEGACY = 'legacy';
    const BUILDER_MODE_CREATOR_PROFILE = 'creator_profile';
    const CREATOR_WORK_ITEM_LIMIT = 6;

    protected $guarded = [];

    protected $attributes = [
        'builder_mode' => self::BUILDER_MODE_LEGACY,
    ];

    protected $casts = [
        'id' => 'integer',
        'domain_id' => 'integer',
        'back_half_changed_at' => 'datetime',
        'user_id' => 'integer',
        'profile_config' => 'array',
        'expires_at' => 'datetime',
        'clicked_at' => 'datetime',
        'activates_at' => 'datetime',
    ];

    public static function isTableRenameDone(): bool
    {
        return (bool) (config('stores.table_rename_done') || config('store.table_rename_done'));
    }

    public static function pivotTable(): string
    {
        return static::isTableRenameDone() ? 'store_link' : 'biolink_link';
    }

    public static function linkeableType(): string
    {
        return static::isTableRenameDone() ? self::MODEL_TYPE : \App\Biolinks\Models\Biolink::MODEL_TYPE;
    }

    public static function widgetTable(): string
    {
        return static::isTableRenameDone() ? 'store_widgets' : 'biolink_widgets';
    }

    public static function appearanceTable(): string
    {
        return static::isTableRenameDone() ? 'store_appearances' : 'biolink_appearances';
    }

    public function getTable(): string
    {
        return static::isTableRenameDone() ? 'stores' : 'biolinks';
    }

    public function getForeignKey(): string
    {
        return 'biolink_id';
    }

    protected static function newFactory()
    {
        return \Database\Factories\StoreFactory::new();
    }

    public function getFrontendRenderData(): array
    {
        return [
            'pageName' => 'biolink-page',
            'data' => new BiolinkResource($this),
        ];
    }

    public function getRenderType(): string
    {
        return static::RENDER_TYPE_FRONTEND;
    }

    public function getDestinationUrlBeforeApplyingMutations(): string
    {
        return $this->short_url;
    }

    public function loadRelationsForRendering(): void
    {
        $this->loadContent();
        $this->setAttribute(
            'is_following',
            auth()->check() && $this->isFollowedBy(auth()->user()),
        );
        // This is a presentation-only attribute. Keep it out of Eloquent's
        // dirty set so click tracking cannot attempt to persist it.
        $this->syncOriginalAttribute('is_following');
    }

    public function getFinalDestinationUrl(): string
    {
        $leapLink = $this->content->first(
            fn($item) => $item->model_type === Link::MODEL_TYPE &&
                $item->leap_until,
        );

        if ($leapLink) {
            return $leapLink->getFinalDestinationUrl();
        } else {
            return parent::getFinalDestinationUrl();
        }
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function links(): BelongsToMany
    {
        $pivotTable = static::pivotTable();
        if (static::isTableRenameDone()) {
            return $this->belongsToMany(
                StoreLink::class,
                $pivotTable,
                'biolink_id',
                'link_id',
            )
                ->using(StorePivot::class)
                ->withPivot(['position', 'animation', 'leap_until', 'active']);
        }
        // Phase1: legacy pivot and legacy Link class for BC with BiolinkResource type hints
        return $this->belongsToMany(
            \App\Biolinks\Models\BiolinkLink::class,
            $pivotTable,
            'biolink_id',
            'link_id',
        )
            ->using(\App\Biolinks\Models\BiolinkPivot::class)
            ->withPivot(['position', 'animation', 'leap_until', 'active']);
    }

    /**
     * Alias for legacy biolinks relation – keep for backward compat
     */
    public function biolinks(): BelongsToMany
    {
        return $this->links();
    }

    public function stores(): BelongsToMany
    {
        return $this->links();
    }

    public function widgets(): HasMany
    {
        if (static::isTableRenameDone()) {
            return $this->hasMany(StoreWidget::class, 'biolink_id');
        }
        return $this->hasMany(\App\Biolinks\Models\BiolinkWidget::class, 'biolink_id');
    }

    /**
     * Legacy alias for widgets using old model
     */
    public function biolinkWidgets(): HasMany
    {
        return $this->hasMany(\App\Biolinks\Models\BiolinkWidget::class, 'biolink_id');
    }

    public function creatorServices(): HasMany
    {
        return $this->hasMany(CreatorService::class, 'store_id');
    }

    public function digitalProducts(): BelongsToMany
    {
        $pivot = static::isTableRenameDone() ? 'digital_product_store' : 'digital_product_biolinks';
        return $this->belongsToMany(
            DigitalProduct::class,
            $pivot,
            'biolink_id',
            'digital_product_id',
        )->withTimestamps();
    }

    /**
     * Legacy alias – biolinks() for DigitalProduct pivot compat
     */
    public function biolinkDigitalProducts(): BelongsToMany
    {
        return $this->digitalProducts();
    }

    public function appearance(): HasOne
    {
        if (static::isTableRenameDone()) {
            return $this->hasOne(StoreAppearance::class, 'biolink_id');
        }
        return $this->hasOne(\App\Biolinks\Models\BiolinkAppearance::class, 'biolink_id');
    }

    public function storeAppearance(): HasOne
    {
        return $this->hasOne(StoreAppearance::class, 'biolink_id');
    }

    public function rules(): MorphMany
    {
        return $this->morphMany(LinkeableRule::class, 'linkeable');
    }

    /**
     * Follow records for the canonical store plus the legacy Biolink alias.
     * Public rendering can resolve the same database row through either model.
     */
    public function creatorFollowables(): HasMany
    {
        return $this->hasMany(FollowableRecord::class, 'followable_id')
            ->whereIn('followable_type', ['store', 'biolink']);
    }

    public function creatorFollowers(): BelongsToMany
    {
        $table = config('follow.followables_table', 'creator_followables');

        return $this->belongsToMany(
            User::class,
            $table,
            'followable_id',
            config('follow.user_foreign_key', 'user_id'),
        )
            ->whereIn("{$table}.followable_type", ['store', 'biolink'])
            ->whereNotNull("{$table}.accepted_at")
            ->withPivot(['accepted_at']);
    }

    public function isFollowedBy(User $user): bool
    {
        return $user->followings()
            ->accepted()
            ->where('followable_id', $this->getKey())
            ->whereIn('followable_type', ['store', 'biolink'])
            ->exists();
    }

    public function pixels(): BelongsToMany
    {
        return $this->morphToMany(
            TrackingPixel::class,
            'linkeable',
            'link_tracking_pixel',
        );
    }

    public function trackedEvents(): MorphMany
    {
        return $this->morphMany(TrackedEvent::class, 'linkeable');
    }

    public function tags(): MorphToMany
    {
        return $this->morphToMany(Tag::class, 'taggable');
    }

    public function domain(): BelongsTo
    {
        return $this->belongsTo(CustomDomain::class, 'domain_id')->select([
            'id',
            'host',
        ]);
    }

    public function loadContent(): self
    {
        $this->loadMissing([
            'widgets',
            'links' => fn(BelongsToMany $query) => $query->with([
                'rules',
                'pixels',
                'domain',
            ]),
            'appearance',
            'rules',
            'pixels',
            'domain',
            'user',
            'digitalProducts' => fn(BelongsToMany $query) => $query
                ->where('status', 'approved')
                ->whereNull('digital_products.deleted_at'),
            'creatorServices' => fn(HasMany $query) => $query->where('status', 'published'),
        ]);
        $this->loadCount('creatorFollowers');

        return $this;
    }

    public function isCreatorProfile(): bool
    {
        return $this->builder_mode === self::BUILDER_MODE_CREATOR_PROFILE;
    }

    /** @return array<int> */
    public function creatorProfileSourceWidgetIds(): array
    {
        return collect($this->profile_config['source_widget_ids'] ?? [])
            ->filter(fn(mixed $id): bool => is_numeric($id))
            ->map(fn(mixed $id): int => (int) $id)
            ->values()
            ->all();
    }

    public function creatorWorkItemCount(): int
    {
        $widgetCount = $this->widgets()
            ->where('active', true)
            ->whereIn('type', ['image', 'text'])
            ->whereNotIn('id', $this->creatorProfileSourceWidgetIds())
            ->count();

        return $widgetCount + $this->links()->wherePivot('active', true)->count();
    }

    public function creatorWorkContent(): Collection
    {
        if (!$this->relationLoaded('links') || !$this->relationLoaded('widgets')) {
            return collect();
        }

        $sourceWidgetIds = $this->creatorProfileSourceWidgetIds();

        return $this->links
            ->concat($this->widgets)
            ->sortBy(
                fn(mixed $item): array => [
                    $item->pinned === 'top' ? 0 : 1,
                    $item->position,
                ],
            )
            ->filter(function (mixed $item) use ($sourceWidgetIds): bool {
                if (!$item->active) {
                    return false;
                }

                if ($item->model_type === StoreLink::MODEL_TYPE || $item->model_type === Link::MODEL_TYPE || $item->model_type === 'biolinkLink') {
                    return true;
                }

                return in_array($item->type, ['image', 'text'], true) &&
                    !in_array($item->id, $sourceWidgetIds, true);
            })
            ->take(self::CREATOR_WORK_ITEM_LIMIT)
            ->values();
    }

    public function publicServiceCount(): int
    {
        return $this->relationLoaded('creatorServices')
            ? $this->creatorServices->count()
            : 0;
    }

    public function publicItemCount(): int
    {
        $products = $this->relationLoaded('digitalProducts')
            ? $this->digitalProducts->count()
            : 0;

        if ($this->isCreatorProfile()) {
            return $products;
        }

        return $products + $this->creatorWorkContent()->count();
    }

    public function adjustPositions(
        $direction = 'decrement',
        int|null $anchor = null,
        int|null $linkToSkip = null,
        int|null $widgetToSkip = null,
    ) {
        $sign = $direction === 'decrement' ? '-' : '+';
        $pivotTable = static::pivotTable();
        $this->links()
            ->newPivotStatement()
            ->where('biolink_id', $this->id)
            ->when(
                $linkToSkip,
                fn($query) => $query->where('link_id', '!=', $linkToSkip),
            )
            ->when(
                $anchor !== null,
                fn($query) => $query->where('position', '>=', $anchor),
            )
            ->update(['position' => DB::raw("position $sign 1")]);
        $this->widgets()
            ->when(
                $widgetToSkip,
                fn($query) => $query->where('id', '!=', $widgetToSkip),
            )
            ->when(
                $anchor !== null,
                fn($query) => $query->where('position', '>=', $anchor),
            )
            ->update(['position' => DB::raw("position $sign 1")]);
    }

    public function applyLeapLink(): void
    {
        $leapLink = $this->content->first(function ($item) {
            return $item->model_type === Link::MODEL_TYPE && $item->leap_until;
        });
        if ($leapLink) {
            $this->long_url = $leapLink->long_url;
        }
    }

    public function toSearchableArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'user_id' => $this->user_id,
            'created_at' => $this->created_at->timestamp ?? '_null',
            'updated_at' => $this->updated_at->timestamp ?? '_null',
            'workspace_id' => $this->workspace_id ?? '_null',
            'rotator' => $this->rotator,
            'model_type' => 'store',
        ];
    }

    public function toNormalizedArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
        ];
    }

    public static function filterableFields(): array
    {
        return [
            'id',
            'name',
            'is_archived',
            'user_id',
            'created_at',
            'updated_at',
            'active',
            'links_count',
            'workspace_id',
            'rotator',
            'type',
        ];
    }

    public static function sortableFields(): array
    {
        return [
            'id',
            'name',
            'created_at',
            'updated_at',
            'clicks_count',
            'links_count',
        ];
    }

    public static function getModelTypeAttribute(): string
    {
        return static::MODEL_TYPE;
    }

    /**
     * Scout – keep batches importable (500) and ensure soft-delete handling.
     */
    protected function makeAllSearchableUsing($query)
    {
        return $query->with(['tags']);
    }

    public function searchableAs(): string
    {
        $prefix = config('scout.prefix') ?? '';
        return $prefix . 'stores';
    }


}
