<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('storefront_payout_intents', function (Blueprint $table): void {
            $table->string('merchant_mode', 8)->nullable();
            $table->string('merchant_key_fingerprint', 64)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('storefront_payout_intents', function (Blueprint $table): void {
            $table->dropColumn(['merchant_mode', 'merchant_key_fingerprint']);
        });
    }
};
