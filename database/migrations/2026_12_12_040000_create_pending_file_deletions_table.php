<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pending_file_deletions', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('creator_id')->nullable()->index();
            $table->unsignedBigInteger('private_bytes')->default(0);
            $table->string('backend_id', 64);
            $table->char('location_fingerprint', 64);
            $table->char('storage_key_hash', 64);
            $table->json('file_attributes');
            $table->timestamps();
            $table->unique(['location_fingerprint', 'storage_key_hash'], 'pfd_location_key_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pending_file_deletions');
    }
};
