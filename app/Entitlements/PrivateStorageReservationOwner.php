<?php

namespace App\Entitlements;

final readonly class PrivateStorageReservationOwner
{
    public function __construct(
        public int $uploaderId,
        public ?int $workspaceId,
    ) {
    }
}
