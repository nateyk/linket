<?php

return [
    'envato_item_id' => 24354590,
    // Enables BeDesk-style incoming email settings UI (IMAP / API / Mailgun / Gmail).
    'incoming_email_integrated' => true,
    'public_images_url' => env('PUBLIC_IMAGES_URL', 'https://media.link.et'),
    'queue_worker_mode' => env('QUEUE_WORKER_MODE', 'horizon'),
];
