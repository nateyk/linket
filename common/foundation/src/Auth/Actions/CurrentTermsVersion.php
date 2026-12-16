<?php

namespace Common\Auth\Actions;

use Common\Pages\CustomPage;

class CurrentTermsVersion
{
    public const SOCIAL_ACCEPTANCE_SESSION_KEY =
        'registration.terms_acceptance';

    public static function resolve(): string
    {
        $body = CustomPage::query()
            ->where('slug', 'terms-of-service')
            ->value('body');

        if (!is_string($body) || $body === '') {
            $body = file_get_contents(
                app('path.common') . '/resources/defaults/terms-of-service.html',
            );
        }

        return hash('sha256', trim((string) $body));
    }
}
