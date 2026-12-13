<?php

namespace App\Entitlements;

enum PendingFileDeletionKind: string
{
    case File = 'file';
    case Upload = 'upload';
}
