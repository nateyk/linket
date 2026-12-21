<?php

namespace App\Links\Actions;

use App\Biolinks\Models\Biolink;
use App\Links\Models\Link;
use App\Stores\Models\Store;

final class StorefrontPasswordAccess
{
    public function allows(Biolink|Store $store): bool
    {
        if (!$store->password) {
            return true;
        }

        if (!request()->hasSession()) {
            return false;
        }

        $remembered = request()->session()->get($this->sessionKey($store));

        return is_string($remembered) &&
            hash_equals(hash('sha256', $store->password), $remembered);
    }

    public function remember(Biolink|Store $store): void
    {
        request()
            ->session()
            ->put($this->sessionKey($store), hash('sha256', $store->password));
    }

    public function lockedPage(Biolink|Store $store): array
    {
        return [
            'loader' => 'linkeablePage',
            'noIndex' => true,
            'data' => [
                'lockedDetail' => true,
                'data' => [
                    'id' => $store->id,
                    'model_type' => $store->model_type,
                    'password' => Link::PLACEHOLDER_PASSWORD,
                ],
            ],
        ];
    }

    private function sessionKey(Biolink|Store $store): string
    {
        return 'storefront_passwords.' . $store->getTable() . '_' . $store->id;
    }
}
