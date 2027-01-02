<?php

use App\TelegramAccess\TelegramAccessQaConfiguration;

// The only environment switch in this release is for the exact isolated
// QA origin. Production and any other host stay disabled, even if the
// QA flag or credentials are accidentally present.
return TelegramAccessQaConfiguration::build(
    (string) env('APP_URL', ''),
    env('TELEGRAM_ACCESS_QA_ENABLED', false) === true,
    [
        'token' => (string) env('TELEGRAM_ACCESS_QA_BOT_TOKEN', ''),
        'username' => (string) env('TELEGRAM_ACCESS_QA_BOT_USERNAME', ''),
        'secret' => (string) env('TELEGRAM_ACCESS_QA_WEBHOOK_SECRET', ''),
    ],
);
