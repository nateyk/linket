<?php

declare(strict_types=1);

namespace App\Payments\Chapa\Exceptions;

use RuntimeException;

final class ChapaBankCatalogException extends RuntimeException
{
    public function __construct(
        public readonly string $reason,
        public readonly ?int $httpStatus = null,
        public readonly ?int $retryAfterSeconds = null,
    ) {
        parent::__construct('Unable to retrieve Chapa payout destinations.');
    }
}
