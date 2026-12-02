<?php

namespace Common\Pages;

use App\Models\User;
use Common\Core\BaseModel;
use Common\Files\Traits\HasAttachedFileEntries;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class CustomPage extends BaseModel
{
    use HasFactory, HasAttachedFileEntries, SoftDeletes;

    const PAGE_TYPE = 'default';
    const MODEL_TYPE = 'customPage';
    public const FEATURE_TYPE = 'feature';
    public const FEATURE_SLUG_PREFIX = 'linket-feature-';

    protected $guarded = [];

    protected $casts = [
        'id' => 'integer',
        'meta' => 'json',
        'deleted_at' => 'datetime',
    ];

    protected $appends = ['model_type'];

    protected function slug(): Attribute
    {
        return Attribute::make(set: fn(string $value) => slugify($value));
    }

    public function featureSlug(): ?string
    {
        return $this->type === self::FEATURE_TYPE
            ? Str::after($this->slug, self::FEATURE_SLUG_PREFIX)
            : null;
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function inlineImages()
    {
        return $this->attachedFileEntriesRelation('inline_image');
    }

    public function toSearchableArray(): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'body' => $this->body,
            'slug' => $this->slug,
            'type' => $this->type,
            'created_at' => $this->created_at->timestamp ?? '_null',
            'updated_at' => $this->updated_at->timestamp ?? '_null',
            'user_id' => $this->user_id,
            'workspace_id' => $this->workspace_id ?? '_null',
        ];
    }

    public function toNormalizedArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->title,
            'image' => $this->meta['image'] ?? null,
            'description' => Str::limit($this->body, 100),
            'model_type' => static::MODEL_TYPE,
        ];
    }

    public static function filterableFields(): array
    {
        return [
            'id',
            'user_id',
            'created_at',
            'updated_at',
            'type',
            'workspace_id',
        ];
    }

    public static function sortableFields(): array
    {
        return ['id', 'created_at', 'updated_at'];
    }

    public static function getModelTypeAttribute(): string
    {
        return static::MODEL_TYPE;
    }

    public static function factory(): CustomPageFactory
    {
        return CustomPageFactory::new();
    }
}
