<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('digital_product_review_events', function (Blueprint $table): void {
            $table->json('notification_snapshot')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('digital_product_review_events', function (Blueprint $table): void {
            $table->dropColumn('notification_snapshot');
        });
    }
};
