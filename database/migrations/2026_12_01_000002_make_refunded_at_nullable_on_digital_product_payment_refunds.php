<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('digital_product_payment_refunds') && Schema::hasColumn('digital_product_payment_refunds', 'refunded_at')) {
            Schema::table('digital_product_payment_refunds', function (Blueprint $table): void {
                $table->timestamp('refunded_at')->nullable()->change();
            });
        }
    }

    public function down(): void
    {
        // Keep refunded_at nullable so pending refunds remain valid on rollback.
    }
};
