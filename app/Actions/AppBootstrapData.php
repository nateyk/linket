<?php

namespace App\Actions;

use App\Biolinks\BiolinksQueryBuilder;
use App\Stores\Resources\StoreResource;
use App\Storefront\ProductFileFormats;
use App\Storefront\ProductSettings;
use Common\Core\Bootstrap\BaseBootstrapData;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Resources\WorkspaceResource;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class AppBootstrapData extends BaseBootstrapData
{
    public function init(): self
    {
        parent::init();
        $this->data['static_public_meta_tags'] = app(\App\Core\Seo\StaticPublicMetadata::class)->all();
        $this->data['linkeableResponse'] = app(Request::class)->route(
            'linkeableResponse',
        );

        if (Auth::check()) {
            $this->data['stores'] = StoreResource::collection(
                (new BiolinksQueryBuilder([]))->paginate(),
            );
            $this->data['biolinks'] = $this->data['stores'];
            $this->data['workspaces'] = WorkspaceResource::collection(
                ActiveWorkspace::getAll(),
            );
        }

        $this->data['settings']['unsplash_is_setup'] = config(
            'services.unsplash.access_key',
        );

        // Expose readiness only, never Chapa credentials. Match the checkout API guard.
        $this->data['settings']['billing']['chapa']['checkout_available'] = app(\App\Payments\ChapaGateway::class)->isEnabled();

        $this->data['telegram_access_enabled'] = Auth::check() && config('telegram-access.ui_enabled') && config('telegram-access.membership_enabled');
        $this->data['telegram_access_sales_enabled'] = \App\TelegramAccess\TelegramOfferVisibility::enabled();
        if ($this->data['telegram_access_enabled']) {
            $this->data['telegram_access_bot_username'] = config('telegram-access.bot_username');
        }

        // Canonical creator-sellable file formats for the product form.
        $this->data['product_file_formats'] = ProductFileFormats::forFrontend();

        // Canonical price policy for the product form (single source of
        // truth for the price hint and the client-side save guard; the
        // server enforces the same policy). Missing limits are null.
        $this->data['product_price_policy'] = app(ProductSettings::class)->forFrontend();

        return $this;
    }

    protected function getAuthRedirectUri(): string
    {
        return '/dashboard';
    }
}
