<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('file_entries', function (Blueprint $table): void {
            $table->char('storage_fingerprint', 64)->nullable()->index('file_entries_storage_fp_idx');
        });

        Schema::table('creator_private_storage_reservations', function (Blueprint $table): void {
            $table->char('location_fingerprint', 64)->nullable();
            $table->char('storage_key_hash', 64)->nullable();
            $table->unique(['location_fingerprint', 'storage_key_hash'], 'cpsr_location_key_unique');
        });
    }

    public function down(): void
    {
        Schema::table('creator_private_storage_reservations', function (Blueprint $table): void {
            $table->dropUnique('cpsr_location_key_unique');
            $table->dropColumn(['location_fingerprint', 'storage_key_hash']);
        });

        Schema::table('file_entries', function (Blueprint $table): void {
            $table->dropIndex('file_entries_storage_fp_idx');
            $table->dropColumn('storage_fingerprint');
        });
    }
};