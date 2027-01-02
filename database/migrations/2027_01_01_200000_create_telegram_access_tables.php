<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Separate from notification bot connections. A private chat can belong
        // to only one creator workspace; verification must come from the bot.
        if (!Schema::hasTable('telegram_access_chats')) {
            Schema::create('telegram_access_chats', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('workspace_id')->constrained()->restrictOnDelete();
                $table->bigInteger('telegram_chat_id')->unique();
                $table->string('chat_type', 16);
                $table->timestamp('verified_at')->nullable();
                $table->timestamp('disconnected_at')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('telegram_access_offers')) {
            Schema::create('telegram_access_offers', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('digital_product_id')->unique()->constrained()->restrictOnDelete();
                $table->foreignId('telegram_access_chat_id')->constrained()->restrictOnDelete();
                $table->unsignedSmallInteger('duration_days');
                $table->timestamps();
            });
        }

        // One immutable sale snapshot per order. A nullable paid window is
        // deliberately not a membership until the canonical order is paid.
        if (!Schema::hasTable('telegram_access_grants')) {
            Schema::create('telegram_access_grants', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('storefront_order_id')->unique()->constrained()->restrictOnDelete();
                $table->foreignId('telegram_access_chat_id')->constrained()->restrictOnDelete();
                $table->unsignedSmallInteger('duration_days');
                $table->timestamp('starts_at')->nullable();
                $table->timestamp('expires_at')->nullable();
                $table->timestamp('revoked_at')->nullable();
                $table->timestamps();
                $table->index(['telegram_access_chat_id', 'starts_at', 'expires_at'], 'telegram_grant_chat_window_idx');
                $table->index(['expires_at', 'revoked_at'], 'telegram_grant_expiry_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('telegram_access_grants');
        Schema::dropIfExists('telegram_access_offers');
        Schema::dropIfExists('telegram_access_chats');
    }
};
