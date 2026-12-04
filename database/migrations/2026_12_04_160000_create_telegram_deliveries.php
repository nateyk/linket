<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('telegram_connections', function (Blueprint $table): void {
            $table->uuid('generation')->nullable();
            $table->timestamp('delivery_blocked_at')->nullable();
        });
        DB::table('telegram_connections')->select('id')->chunkById(250, function ($connections): void {
            foreach ($connections as $connection) {
                DB::table('telegram_connections')->where('id', $connection->id)
                    ->whereNull('generation')->update(['generation' => Str::uuid()->toString()]);
            }
        });

        Schema::create('telegram_deliveries', function (Blueprint $table): void {
            $table->uuid('event_id')->primary();
            $table->foreign('event_id')->references('id')->on('notification_outbox')->cascadeOnDelete();
            $table->uuid('connection_generation');
            $table->string('status', 20)->default('pending');
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('available_at');
            $table->string('error_code', 32)->nullable();
            $table->unsignedBigInteger('provider_message_id')->nullable();
            $table->timestamps();
            $table->index(['status', 'available_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('telegram_deliveries');
        Schema::table('telegram_connections', fn (Blueprint $table) => $table->dropColumn(['generation', 'delivery_blocked_at']));
    }
};
