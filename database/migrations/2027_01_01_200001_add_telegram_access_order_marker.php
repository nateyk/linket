<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('storefront_orders', 'telegram_access_order')) {
            Schema::table('storefront_orders', function (Blueprint $table): void {
                $table->boolean('telegram_access_order')->default(false);
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('storefront_orders', 'telegram_access_order')) {
            Schema::table('storefront_orders', fn (Blueprint $table) => $table->dropColumn('telegram_access_order'));
        }
    }
};
