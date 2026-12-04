<?php

namespace App\Courses\Models;

use Common\Files\FileEntry;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Lesson extends Model
{
    protected $table = 'course_lessons';

    protected $fillable = [
        'chapter_id',
        'course_id',
        'title',
        'content',
        'summary',
        'video_type',
        'video_file_entry_id',
        'video_url',
        'duration_seconds',
        'status',
        'content_type',
        'sort_order',
    ];

    protected $casts = [
        'chapter_id' => 'integer',
        'course_id' => 'integer',
        'video_file_entry_id' => 'integer',
        'duration_seconds' => 'integer',
        'sort_order' => 'integer',
        'content_type' => 'string',
    ];

    public function chapter(): BelongsTo
    {
        return $this->belongsTo(Chapter::class, 'chapter_id');
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function videoFile(): BelongsTo
    {
        return $this->belongsTo(FileEntry::class, 'video_file_entry_id');
    }

    public function resources(): HasMany
    {
        return $this->hasMany(LessonResource::class, 'lesson_id')->orderBy('sort_order')->orderBy('id');
    }

    public function quiz(): \Illuminate\Database\Eloquent\Relations\HasOne
    {
        return $this->hasOne(Quiz::class);
    }

    public function isPublished(): bool
    {
        return $this->status === 'published';
    }

    public function isDraft(): bool
    {
        return $this->status === 'draft';
    }

    /**
     * P1-C: why this lesson cannot be published, or null when it can.
     * A video lesson counts with a video (upload or URL) or a written
     * summary; a readable lesson needs body text. Mirrors the TypeScript
     * lessonPublishBlockReason() in lesson-dirty.ts — keep both in sync.
     */
    public function publishBlockReason(): ?string
    {
        if (!trim((string) $this->title)) {
            return 'title';
        }

        $body = trim(
            preg_replace(
                '/\s+/u',
                ' ',
                html_entity_decode(strip_tags((string) $this->content), ENT_QUOTES, 'UTF-8'),
            ) ?? '',
        );

        if ($this->content_type === 'video') {
            if ($this->video_file_entry_id) {
                return null;
            }
            if (trim((string) $this->video_url) !== '') {
                return null;
            }
            return $body !== '' ? null : 'video';
        }

        return $body !== '' ? null : 'content';
    }

    public function hasContent(): bool
    {
        return $this->publishBlockReason() === null;
    }

    public function scopePublished($query)
    {
        return $query->where('status', 'published');
    }
}
