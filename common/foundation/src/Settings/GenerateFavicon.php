<?php

namespace Common\Settings;

use Common\Files\PublicMediaUrl;

class GenerateFavicon
{
    public function execute(string $imgSource): void
    {
        $value = PublicMediaUrl::normalize(trim($imgSource));
        if (!$value) {
            return;
        }

        app(Settings::class)->save(['branding.favicon' => $value]);
    }
}
