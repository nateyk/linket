<?php

return json_decode(
    file_get_contents(resource_path('client/landing/feature-page-links.json')),
    true,
    flags: JSON_THROW_ON_ERROR,
);
