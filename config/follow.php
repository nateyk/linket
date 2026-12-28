<?php

use Overtrue\LaravelFollow\Followable;

return [
    // Linket users use unsigned INT primary keys, so the application-owned
    // migration intentionally does not use the package's BIGINT default.
    'uuids' => false,
    'user_foreign_key' => 'user_id',
    'followables_table' => 'creator_followables',
    'followables_model' => Followable::class,
];
