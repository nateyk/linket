<?php

namespace App\Storefront\Models;

use Illuminate\Database\Eloquent\Model;

final class PayoutAccountTransition extends Model
{
    public const ADDED = 'added';
    public const UPDATED = 'updated';
    public const APPROVED = 'approved';
    public const REJECTED = 'rejected';
    public const DEACTIVATED = 'deactivated';

    protected $fillable = ['payout_method_id', 'creator_id', 'change'];

    protected $casts = [
        'payout_method_id' => 'integer',
        'creator_id' => 'integer',
    ];
}
