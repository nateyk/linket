<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (
            !Schema::hasColumn('users', 'terms_accepted_at') ||
            !Schema::hasColumn('users', 'terms_version')
        ) {
            Schema::table('users', function (Blueprint $table): void {
                if (!Schema::hasColumn('users', 'terms_accepted_at')) {
                    $table->timestamp('terms_accepted_at')->nullable();
                }

                if (!Schema::hasColumn('users', 'terms_version')) {
                    $table->string('terms_version', 64)->nullable();
                }
            });
        }
    }

    public function down(): void
    {
        // Keep acceptance evidence when rolling back application code.
    }
};
