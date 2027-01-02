<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('telegram_access_memberships', function (Blueprint $table): void {
            $table->timestamp('next_reconcile_at')->nullable();
            $table->index(['status', 'next_reconcile_at', 'id'], 'telegram_membership_reconcile_due');
        });
    }

    public function down(): void
    {
        Schema::table('telegram_access_memberships', function (Blueprint $table): void {
            $table->dropIndex('telegram_membership_reconcile_due');
            $table->dropColumn('next_reconcile_at');
        });
    }
};
