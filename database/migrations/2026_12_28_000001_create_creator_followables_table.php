<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('creator_followables', function (Blueprint $table): void {
            $table->id();
            // users.id is an unsigned INT in the existing Linket schema.
            $table->unsignedInteger('user_id')->index();
            // Store IDs use the framework's BIGINT key. No FK is used because
            // the canonical store table can be `stores` or legacy `biolinks`.
            $table->unsignedBigInteger('followable_id');
            $table->string('followable_type');
            $table->timestamp('accepted_at')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'followable_id', 'followable_type']);
            $table->index(['followable_type', 'followable_id']);
            $table->index(['followable_type', 'accepted_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('creator_followables');
    }
};
