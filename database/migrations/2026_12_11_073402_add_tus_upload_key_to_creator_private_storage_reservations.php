<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (
            Schema::hasTable('creator_private_storage_reservations')
            && !Schema::hasColumn('creator_private_storage_reservations', 'tus_upload_key')
        ) {
            Schema::table('creator_private_storage_reservations', function (Blueprint $table): void {
                $table->uuid('tus_upload_key')->nullable();
            });
        }
    }

    public function down(): void
    {
        if (
            Schema::hasTable('creator_private_storage_reservations')
            && Schema::hasColumn('creator_private_storage_reservations', 'tus_upload_key')
        ) {
            Schema::table('creator_private_storage_reservations', function (Blueprint $table): void {
                $table->dropColumn('tus_upload_key');
            });
        }
    }
};
