<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('notification_outbox', function (Blueprint $table): void {
            $table->json('review_ids')->nullable();
            $table->boolean('broadcast_pending')->default(false);
            $table->index(['broadcast_pending', 'available_at'], 'notification_outbox_broadcast_due');
        });
    }

    public function down(): void
    {
        Schema::table('notification_outbox', function (Blueprint $table): void {
            $table->dropIndex('notification_outbox_broadcast_due');
            $table->dropColumn(['review_ids', 'broadcast_pending']);
        });
    }
};
