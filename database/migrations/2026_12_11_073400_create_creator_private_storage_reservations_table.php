<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('creator_private_storage_reservations', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->unsignedInteger('creator_id');
            $table->unsignedBigInteger('workspace_id');
            $table->string('upload_type', 64);
            $table->string('backend_id', 64)->nullable();
            $table->string('storage_key', 1024)->nullable();
            $table->string('upload_strategy', 32);
            $table->text('multipart_upload_id')->nullable();
            $table->unsignedBigInteger('file_size');
            $table->timestamp('expires_at')->index();
            $table->timestamps();
            $table->index(['creator_id', 'expires_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('creator_private_storage_reservations');
    }
};
