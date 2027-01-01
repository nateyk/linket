<?php

return [
    // Internal commerce can be exercised in isolated QA. Do not expose or
    // configure an environment switch until membership and public UI are ready.
    'commerce_enabled' => false,
    'public_listing_enabled' => false,
    'ui_enabled' => false,
    'membership_enabled' => false,
    'recovery_enabled' => false,
    'webhook_enabled' => false,
    // No live credential or registration switch until isolated bot QA.
    'bot_token' => null,
    'bot_username' => null,
    'webhook_secret' => null,
    'webhook_url' => null,
];
