<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('messaging_conversations', function (Blueprint $table): void {
            $table->id();
            // Store can resolve to either the canonical stores table or the
            // legacy biolinks table, so this intentionally has no FK.
            $table->unsignedBigInteger('store_id');
            $table->unsignedInteger('customer_id');
            $table->foreign('customer_id')->references('id')->on('users')->cascadeOnDelete();
            $table->unsignedInteger('creator_id');
            $table->foreign('creator_id')->references('id')->on('users')->cascadeOnDelete();
            $table->unsignedInteger('customer_unread_count')->default(0);
            $table->unsignedInteger('creator_unread_count')->default(0);
            $table->timestamp('last_message_at')->nullable();
            $table->timestamps();

            $table->unique(['store_id', 'customer_id']);
            $table->index(['creator_id', 'store_id']);
            $table->index(['customer_id', 'last_message_at']);
        });

        Schema::create('messaging_messages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('conversation_id')
                ->constrained('messaging_conversations')
                ->cascadeOnDelete();
            $table->unsignedInteger('sender_id');
            $table->foreign('sender_id')->references('id')->on('users')->cascadeOnDelete();
            $table->uuid('client_id')->nullable();
            $table->text('body');
            $table->timestamps();

            $table->unique(['conversation_id', 'client_id']);
            $table->index(['conversation_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('messaging_messages');
        Schema::dropIfExists('messaging_conversations');
    }
};
