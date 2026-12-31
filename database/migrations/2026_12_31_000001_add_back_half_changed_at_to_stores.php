<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['stores', 'biolinks'] as $table) {
            if (Schema::hasTable($table) && !Schema::hasColumn($table, 'back_half_changed_at')) {
                Schema::table($table, fn (Blueprint $blueprint) => $blueprint->timestamp('back_half_changed_at')->nullable());
            }
        }
    }

    public function down(): void
    {
        foreach (['stores', 'biolinks'] as $table) {
            if (Schema::hasTable($table) && Schema::hasColumn($table, 'back_half_changed_at')) {
                Schema::table($table, fn (Blueprint $blueprint) => $blueprint->dropColumn('back_half_changed_at'));
            }
        }
    }
};
