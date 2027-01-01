<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('telegram_access_identities')) {
            Schema::create('telegram_access_identities', function (Blueprint $table): void {
                $table->id();
                $table->unsignedInteger('user_id')->unique();
                $table->foreign('user_id')->references('id')->on('users')->restrictOnDelete();
                $table->unsignedBigInteger('telegram_user_id')->unique();
                $table->timestamp('confirmed_at');
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('telegram_access_link_challenges')) {
            Schema::create('telegram_access_link_challenges', function (Blueprint $table): void {
                $table->id();
                $table->uuid('public_id')->unique();
                $table->unsignedInteger('user_id')->index();
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
                $table->string('token_hash', 64)->unique();
                $table->unsignedBigInteger('candidate_telegram_user_id')->nullable();
                $table->string('confirmation_hash')->nullable();
                $table->unsignedTinyInteger('failed_attempts')->default(0);
                $table->timestamp('expires_at')->index();
                $table->timestamp('captured_at')->nullable();
                $table->timestamp('confirmed_at')->nullable();
                $table->timestamp('invalidated_at')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasColumn('telegram_access_chats', 'telegram_owner_user_id')) {
            Schema::table('telegram_access_chats', function (Blueprint $table): void {
                $table->unsignedBigInteger('telegram_owner_user_id')->nullable();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('telegram_access_link_challenges');
        Schema::dropIfExists('telegram_access_identities');
        if (Schema::hasColumn('telegram_access_chats', 'telegram_owner_user_id')) {
            Schema::table('telegram_access_chats', fn (Blueprint $table) => $table->dropColumn('telegram_owner_user_id'));
        }
    }
};
