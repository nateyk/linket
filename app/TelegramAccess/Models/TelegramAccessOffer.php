<?php

namespace App\TelegramAccess\Models;

use Illuminate\Database\Eloquent\Model;

final class TelegramAccessOffer extends Model
{
    protected $fillable = ['digital_product_id', 'telegram_access_chat_id', 'duration_days'];

    protected $casts = ['digital_product_id' => 'integer', 'telegram_access_chat_id' => 'integer', 'duration_days' => 'integer'];
}
