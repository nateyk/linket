<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notification_outbox', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('event_type', 64);
            $table->unsignedBigInteger('aggregate_id');
            $table->unsignedBigInteger('recipient_id');
            $table->unsignedInteger('attempts')->default(0);
            $table->timestamp('available_at');
            $table->timestamp('processed_at')->nullable();
            $table->string('outcome', 16)->nullable();
            $table->timestamps();

            $table->unique(['event_type', 'aggregate_id', 'recipient_id']);
            $table->index(['processed_at', 'available_at', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_outbox');
    }
};
