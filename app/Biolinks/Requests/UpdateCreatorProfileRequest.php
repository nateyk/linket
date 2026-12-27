<?php

namespace App\Biolinks\Requests;

use App\Biolinks\Models\Biolink;
use App\Stores\Models\Store;
use Common\Files\FileEntry;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;

class UpdateCreatorProfileRequest extends FormRequest
{
    private const SOCIAL_TYPES = [
        'mail',
        'facebook',
        'twitter',
        'instagram',
        'tiktok',
        'youtube',
        'soundcloud',
        'bandcamp',
        'linkedin',
        'whatsapp',
        'telegram',
        'twitch',
        'patreon',
        'pinterest',
        'spotify',
        'amazon',
        'snapchat',
        'apple',
    ];

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'display_name' => ['required', 'string', 'max:80'],
            'profile_title' => ['nullable', 'string', 'max:120'],
            'seo_entity' => ['sometimes', 'nullable', 'in:Person,Organization'],
            'seo_title' => ['sometimes', 'nullable', 'string', 'max:80'],
            'seo_description' => ['sometimes', 'nullable', 'string', 'max:200'],
            'seo_noindex' => ['sometimes', 'boolean'],
            'seo_image' => ['sometimes', 'nullable', 'string', 'max:2048', $this->profileImageRule(...), function ($attribute, $value, $fail) {
                if (!app(\App\Core\Seo\StorefrontMetadata::class)->image($value)) {
                    $fail(__('Choose a public sharing image.'));
                }
            }],
            'bio' => ['nullable', 'string', 'max:150'],
            'about_html' => ['nullable', 'string', 'max:20000'],
            'avatar_url' => ['nullable', 'string', 'max:2048', $this->profileImageRule(...)],
            'cover_url' => ['nullable', 'string', 'max:2048', $this->profileImageRule(...)],
            'available_for_work' => ['required', 'boolean'],
            'allow_customer_messages' => ['sometimes', 'boolean'],
            'skills' => ['present', 'array', 'max:8'],
            'skills.*' => ['required', 'string', 'max:32', 'distinct:ignore_case'],
            'follow_url' => ['nullable', 'url:http,https', 'max:2048'],
            'contact_url' => ['nullable', 'string', 'max:2048', $this->contactRule(...)],
            'social_links' => ['present', 'array:' . implode(',', self::SOCIAL_TYPES)],
            'social_links.*' => ['nullable', 'string', 'max:2048'],
            'featured_product_ids' => ['present', 'array', 'max:6'],
            'featured_product_ids.*' => ['integer', 'distinct'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'skills' => collect($this->input('skills', []))
                ->filter(fn(mixed $skill): bool => is_string($skill))
                ->map(fn(string $skill): string => trim($skill))
                ->filter()
                ->values()
                ->all(),
            'social_links' => collect($this->input('social_links', []))
                ->only(self::SOCIAL_TYPES)
                ->filter(fn(mixed $url): bool => is_string($url) && trim($url) !== '')
                ->map(fn(string $url): string => trim($url))
                ->all(),
        ]);
    }

    private function contactRule(string $attribute, mixed $value, \Closure $fail): void
    {
        if (
            filter_var($value, FILTER_VALIDATE_EMAIL) === false &&
            filter_var($value, FILTER_VALIDATE_URL) === false
        ) {
            $fail(__('The contact destination must be a valid email address or URL.'));
        }
    }

    private function profileImageRule(
        string $attribute,
        mixed $value,
        \Closure $fail,
    ): void {
        if (!is_string($value)) {
            $fail(__('The :attribute format is invalid.'));

            return;
        }

        $scheme = Str::lower((string) parse_url($value, PHP_URL_SCHEME));
        if (
            in_array($scheme, ['http', 'https'], true) &&
            filter_var($value, FILTER_VALIDATE_URL) !== false
        ) {
            return;
        }

        $path = ltrim($value, '/');
        if (
            $scheme !== '' ||
            !Str::startsWith($path, 'storage/') ||
            Str::contains($path, ['..', '\\', "\0", '?', '#'])
        ) {
            $fail(__('The :attribute must be a valid uploaded image.'));

            return;
        }

        // Resolve owning entity for both legacy biolink and canonical store routes.
        // Store route uses {store}, legacy uses {id} or {biolink}. Route model binding may give a model instance.
        $routeValue = $this->route('store') ?? $this->route('biolink') ?? $this->route('id');
        $entity = null;
        if ($routeValue instanceof Store || $routeValue instanceof Biolink) {
            $entity = $routeValue;
        } elseif (is_numeric($routeValue) && (int) $routeValue > 0) {
            $id = (int) $routeValue;
            $entity = Store::query()->select(['id', 'workspace_id'])->find($id)
                ?? Biolink::query()->select(['id', 'workspace_id'])->find($id);
        } else {
            // Fallback: probe all possible keys (handles _method spoofed POST where route param may be hidden)
            foreach (['store', 'biolink', 'id'] as $key) {
                $val = $this->route($key);
                if ($val instanceof Store || $val instanceof Biolink) {
                    $entity = $val;
                    break;
                }
                if (is_numeric($val) && (int) $val > 0) {
                    $found = Store::query()->select(['id', 'workspace_id'])->find((int) $val)
                        ?? Biolink::query()->select(['id', 'workspace_id'])->find((int) $val);
                    if ($found) {
                        $entity = $found;
                        break;
                    }
                }
            }
        }
        $user = $this->user();

        $isOwnedImage = $entity && $user && FileEntry::query()
            ->where('file_name', basename($path))
            ->where('owner_id', $user->id)
            ->where('workspace_id', $entity->workspace_id)
            ->where('upload_type', 'linkImages')
            ->where('public', true)
            ->where('type', 'image')
            ->where('mime', 'like', 'image/%')
            ->exists();

        if (!$isOwnedImage) {
            $fail(__('The :attribute must be a valid uploaded image.'));
        }
    }
}
