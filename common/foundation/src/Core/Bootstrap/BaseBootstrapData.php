<?php

namespace Common\Core\Bootstrap;

use App\Models\User;
use Common\Billing\Subscription;
use Common\Billing\Gateways\Stripe\FormatsMoney;
use Common\Core\AppUrl;
use Common\Files\Uploads\Uploads;
use Common\Localizations\Localization;
use Common\Settings\Themes\CssTheme;
use Common\Websockets\GetWebsocketCredentialsForClient;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\View;
use Jenssegers\Agent\Agent;

class BaseBootstrapData implements BootstrapData
{
    use FormatsMoney;

    protected array $data = [];
    public array $cssThemes = [];
    public CssTheme $initialTheme;

    public function getEncoded(): string
    {
        $this->resolveCurrentSubscription();

        if (($user = $this->data['user'] ?? null) instanceof User) {
            $this->data['user'] = $user->toArray();
        }

        return json_encode($this->data);
    }

    protected function resolveCurrentSubscription(): void
    {
        $user = $this->data['user'] ?? null;
        if (!($user instanceof User) || $user->relationLoaded('subscription')) {
            return;
        }

        $subscriptions = $user->relationLoaded('subscriptions')
            ? $user->subscriptions
            : $user->subscriptions()->with('price')->get();

        $subscription = $subscriptions->first(
            fn (Subscription $subscription): bool => $subscription->valid(),
        );
        $subscription?->loadMissing('price');

        $user->setRelation('subscription', $subscription);
    }

    public function set(string $key, mixed $value): static
    {
        Arr::set($this->data, $key, $value);
        return $this;
    }

    public function get($key = null)
    {
        $this->resolveCurrentSubscription();

        return $key ? Arr::get($this->data, $key) : $this->data;
    }

    public function init(): self
    {
        $this->data['settings'] = settings()->getUnflattened();
        $this->data['settings'][
            'broadcasting'
        ] = (new GetWebsocketCredentialsForClient())->execute();
        $this->data['csrf_token'] = csrf_token();
        $this->data['is_mobile_device'] = app(Agent::class)->isMobile();
        $this->data['settings']['base_url'] = config('app.url');
        $this->data['settings']['asset_url'] = config('app.asset_url');
        $this->data['settings']['public_images_url'] = config('app.public_images_url');
        $this->data['settings']['html_base_uri'] = app(
            AppUrl::class,
        )->htmlBaseUri;
        $this->data['settings']['version'] = config('app.version');
        $this->data['sentry_release'] = config('sentry.release');
        $this->data['sentry_environment'] = config('sentry.environment') ?: app()->environment();
        $this->data['default_meta_tags'] = $this->getDefaultMetaTags();
        $this->data['user'] = $this->getCurrentUser();
        $this->data['auth_redirect_uri'] = $this->getAuthRedirectUri();
        $this->data['guest_role'] = app('guestRole')?->load('permissions');
        $this->setCssThemes();
        $this->setUploadingTypes();
        $this->setLocalizationData();

        if (config('app.notifications_integrated') && $this->data['user']) {
            $this->data['user']->loadCount('unreadNotifications');
        }

        $alreadyAccepted =
            !settings('cookie_notice.enable') ||
            (bool) Arr::get($_COOKIE, 'cookie_notice', false);
        $this->data['show_cookie_notice'] =
            !$alreadyAccepted && $this->isCookieLawCountry();

        $this->data['is_settings_preview'] =
            request('settingsPreview') === 'true';

        if ($this->data['user']) {
            $this->data['user']->createOrTouchSession();
        }

        // only used on landing page and will be fetched landing page data loader
        unset($this->data['settings']['landingPage']);

        return $this;
    }

    protected function setLocalizationData()
    {
        $this->data['i18n'] = [
            'locales' => Localization::query()
                ->select(['name', 'language', 'direction'])
                ->get()
                ->map(function (Localization $localization) {
                    if (
                        settings('i18n.enable', true) &&
                        $localization->language === app()->getLocale()
                    ) {
                        $localization->loadLines();
                    }
                    return [
                        'name' => $localization->name,
                        'language' => $localization->language,
                        'direction' => $localization->direction,
                        'lines' => $localization->lines ?? [],
                    ];
                }),
            'active' => app()->getLocale(),
            'direction' =>
                Localization::where('language', app()->getLocale())->first()
                    ?->direction ?? 'ltr',
        ];
    }

    protected function setCssThemes(
        string $defaultSchemeSetting = 'themes.default_scheme',
        string $schemeCookieName = 'be-color-scheme',
    ): void {
        $themes = $this->getThemes();
        $adminSelectedDefaultScheme =
            settings($defaultSchemeSetting) ?? 'system'
                ? 'light'
                : settings($defaultSchemeSetting);
        $cookieScheme = Arr::get($_COOKIE, $schemeCookieName);
        $selectedScheme =
            $cookieScheme === 'light' || $cookieScheme === 'dark'
                ? $cookieScheme
                : $adminSelectedDefaultScheme;

        // Ensure we always have fallback themes even if DB is empty
        $defaultLight =
            $themes->where('default_light', true)->first()
            ?? $themes->first()
            ?? $this->getDefaultCssTheme('light');
        $defaultDark =
            $themes->where('default_dark', true)->first()
            ?? $defaultLight;

        $this->cssThemes = [
            'light' => $defaultLight,
            'dark' => $defaultDark,
        ];

        // Resolve 'system' scheme to actual theme based on user preference or default
        $resolvedScheme = $selectedScheme;
        if ($selectedScheme === 'system') {
            // Default to light for 'system' if no preference detected
            $resolvedScheme = 'light';
        }

        $this->initialTheme =
            $this->cssThemes[$resolvedScheme] ??
            Arr::first($this->cssThemes) ??
            $defaultLight;
    }

    protected function getDefaultCssTheme(string $type): CssTheme
    {
        return new CssTheme([
            'type' => 'site',
            'name' => $type === 'light' ? 'Default Light' : 'Default Dark',
            'default_light' => $type === 'light',
            'default_dark' => $type === 'dark',
            'colors' => json_encode([]),
            'css' => '',
        ]);
    }

    public function getThemes(): Collection
    {
        $themes = CssTheme::where('type', 'site')
            ->where(function (Builder $builder) {
                $builder
                    ->where('default_dark', true)
                    ->orWhere('default_light', true);
            })
            ->get();

        if ($themes->isEmpty()) {
            $themes = CssTheme::limit(2)->get();
        }

        return $themes;
    }

    /**
     * Load current user and his roles.
     */
    public function getCurrentUser(): ?User
    {
        $user = request()->user();
        if ($user) {
            // load user subscriptions, if billing is enabled
            if (
                settings('billing.enable') &&
                !$user->relationLoaded('subscriptions')
            ) {
                $user->load('subscriptions.price');
            }

            // load user roles, if not already loaded
            if (!$user->relationLoaded('roles')) {
                $user->load('roles');
            }

            if (!$user->relationLoaded('permissions')) {
                $user->loadPermissions();
            }
        }

        return $user;
    }

    protected function getAuthRedirectUri(): string
    {
        return '/';
    }

    protected function setUploadingTypes()
    {
        $configForFrontend = [];

        foreach (Uploads::getAllTypes() as $uploadType) {
            $backendIds = $uploadType->backendIds;
            // Fallback to local backend when no backends configured (handles missing courseResources/courseVideos backend)
            if (empty($backendIds)) {
                $fallback = Arr::first(
                    Uploads::getAllBackends(),
                    fn($backend) => $backend->type === 'local',
                ) ?? Arr::first(Uploads::getAllBackends());
                if ($fallback) {
                    $backendIds = [$fallback->id];
                }
            }
            $configForFrontend[$uploadType->name] = [
                'visibility' => $uploadType->visibility,
                'max_file_size' => $uploadType->maxFileSize(),
                'accept' => $uploadType->acceptedFileTypes(),
                'backends' => array_map(function ($backendId) {
                    $backend = Uploads::backend($backendId);

                    // fallback to local backend if not found
                    if (!$backend) {
                        $backend = Arr::first(
                            Uploads::getAllBackends(),
                            fn($backend) => $backend->type === 'local',
                        );
                    }

                    // final fallback if no backends at all
                    if (!$backend) {
                        $backend = Arr::first(Uploads::getAllBackends());
                    }

                    $data = [
                        'id' => $backendId,
                        'driver' => $backend ? $backend->baseDriver : 'local',
                    ];

                    if ($backend && $backend->isS3()) {
                        $data['direct_upload'] = $backend->usesDirectUpload();
                    }

                    return $data;
                }, $backendIds),
            ];
        }

        // not needed for frontend
        unset($this->data['uploading']['backends']);
        unset($this->data['uploading']['types']);

        // set only partial config for frontend
        $this->data['uploading_types'] = $configForFrontend;
    }

    protected function getDefaultMetaTags(): string
    {
        $pageName = 'landing-page';
        if (View::exists("editable-views::seo-tags.$pageName")) {
            return view("editable-views::seo-tags.$pageName")->render();
        } else {
            return view("seo.$pageName.seo-tags")->render();
        }
    }

    protected function isCookieLawCountry(): bool
    {
        $isoCode = geoip(getIp())['iso_code'];
        // prettier-ignore
        return in_array($isoCode, ['AT', 'BE', 'BG', 'BR', 'CY', 'CZ', 'DE', 'DK', 'EE', 'EL', 'ES', 'FI', 'FR', 'GB', 'HR', 'HU', 'IE', 'IT','LT', 'LU', 'LV', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK',
        ]);
    }
}
