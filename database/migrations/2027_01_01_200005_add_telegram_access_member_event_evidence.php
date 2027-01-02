<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('telegram_access_memberships', function (Blueprint $table): void {
            $table->timestamp('approval_requested_at')->nullable();
            $table->unsignedBigInteger('approval_request_update_id')->nullable();
        });
        Schema::create('telegram_access_member_events', function (Blueprint $table): void {
            $table->unsignedBigInteger('update_id')->primary();
            $table->foreignId('telegram_access_membership_id');
            $table->foreign('telegram_access_membership_id', 'telegram_member_event_membership_fk')->references('id')->on('telegram_access_memberships')->restrictOnDelete();
            $table->unsignedBigInteger('access_bot_user_id');
            $table->boolean('performed_by_access_bot');
            $table->string('old_status', 24);
            $table->string('new_status', 24);
            $table->timestamp('event_at');
            $table->timestamp('created_at');
            $table->index(['telegram_access_membership_id', 'event_at', 'update_id'], 'telegram_member_event_sequence');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('telegram_access_member_events');
        Schema::table('telegram_access_memberships', fn (Blueprint $table) => $table->dropColumn(['approval_requested_at', 'approval_request_update_id']));
    }
};
