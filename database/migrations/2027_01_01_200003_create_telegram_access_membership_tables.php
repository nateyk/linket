<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('telegram_access_memberships')) {
            Schema::create('telegram_access_memberships', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('telegram_access_chat_id')->constrained()->restrictOnDelete();
                $table->foreignId('telegram_access_identity_id')->constrained()->restrictOnDelete();
                $table->string('status', 24)->default('pending')->index();
                $table->timestamp('managed_at')->nullable();
                $table->timestamp('removed_at')->nullable();
                $table->timestamps();
                $table->unique(['telegram_access_chat_id', 'telegram_access_identity_id'], 'telegram_membership_chat_identity_unique');
            });
        }

        if (!Schema::hasTable('telegram_access_invites')) {
            Schema::create('telegram_access_invites', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('telegram_access_membership_id')->constrained()->restrictOnDelete();
                $table->string('link_hash', 64)->unique();
                $table->text('encrypted_link');
                $table->timestamp('expires_at')->index();
                $table->timestamp('consumed_at')->nullable();
                $table->timestamp('revoked_at')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('telegram_access_webhook_updates')) {
            Schema::create('telegram_access_webhook_updates', function (Blueprint $table): void {
                $table->unsignedBigInteger('update_id')->primary();
                $table->string('status', 16);
                $table->timestamp('created_at')->index();
                $table->timestamp('processed_at')->nullable();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('telegram_access_webhook_updates');
        Schema::dropIfExists('telegram_access_invites');
        Schema::dropIfExists('telegram_access_memberships');
    }
};
