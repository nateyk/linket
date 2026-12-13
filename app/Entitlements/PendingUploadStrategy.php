<?php

namespace App\Entitlements;

enum PendingUploadStrategy: string
{
    case Local = 'local';
    case S3Simple = 's3-simple';
    case S3Multipart = 's3-multipart';
    case Tus = 'tus';
}
