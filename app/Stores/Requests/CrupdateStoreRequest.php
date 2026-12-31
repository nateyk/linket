<?php

namespace App\Stores\Requests;

use App\Biolinks\Requests\CrupdateBiolinkRequest;
use Dedoc\Scramble\Attributes\SchemaName;

/** Canonical and legacy storefront updates share the same validation. */
#[SchemaName('CrupdateStoreBody')]
class CrupdateStoreRequest extends CrupdateBiolinkRequest
{
    public function authorize(): bool
    {
        return true;
    }
}
