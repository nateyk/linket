<?php

namespace App\TelegramAccess;

use App\Core\Seo\ProductSearchOverrides;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\ProductSettings;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Validation\Rule;

final class TelegramOfferInput
{
    public function validate(Request $request, ?DigitalProduct $existing, bool $draft = false): array
    {
        abort_unless(config('telegram-access.ui_enabled'), 422, __('Telegram access is not yet available.'));
        $rules = [
            ...ProductSearchOverrides::rules(),
            'type' => ['sometimes', Rule::in([TelegramAccessGrantService::PRODUCT_TYPE])],
            'title' => $draft ? 'sometimes|nullable|string|max:160' : 'required|string|max:160',
            'description' => 'sometimes|nullable|string|max:20000',
            'price_cents' => $draft ? 'sometimes|integer|min:100' : 'required|integer|min:100',
            'currency' => 'sometimes|nullable|in:ETB,etb',
            'cover_file_entry_id' => 'sometimes|nullable|integer|exists:file_entries,id',
            'biolink_ids' => 'sometimes|nullable|array',
            'biolink_ids.*' => 'integer|distinct|exists:biolinks,id',
            'file_ids' => 'prohibited',
            'sample_file_ids' => 'prohibited',
            'sample_titles' => 'prohibited',
            'sample_durations' => 'prohibited',
        ];
        $rules['telegram_chat_record_id'] = $existing ? 'prohibited' : 'required|integer|min:1';
        $rules['telegram_duration_days'] = $existing ? 'prohibited' : ['required', 'integer', Rule::in(array_column(AccessTerm::cases(), 'value'))];
        $data = $request->validate($rules);
        if (isset($data['price_cents'])) {
            app(ProductSettings::class)->enforcePricePolicy((int) $data['price_cents']);
        }
        $data = Arr::except($data, ['file_ids', 'sample_file_ids', 'sample_titles', 'sample_durations']);

        return array_filter($data, static fn ($value) => $value !== null)
            + Arr::only($data, ['description', 'cover_file_entry_id', 'seo_title', 'seo_description'])
            + ['type' => TelegramAccessGrantService::PRODUCT_TYPE];
    }
}
