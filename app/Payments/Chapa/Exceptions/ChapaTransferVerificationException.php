<?php

declare(strict_types=1);

namespace App\Payments\Chapa\Exceptions;

use RuntimeException;

/** Safe provider error metadata: never includes response bodies or credentials. */
final class ChapaTransferVerificationException extends RuntimeException
{
    public function __construct(
        public readonly string $errorCode,
        public readonly ?int $httpStatus = null,
        public readonly ?int $retryAfterSeconds = null,
    ) {
        parent::__construct('Unable to verify transfer settlement with Chapa.');
    }
}
