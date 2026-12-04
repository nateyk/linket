<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('chapa_subscription_notices', function (Blueprint $table): void {
            $table->id();
            $table->unsignedInteger('subscription_id');
            $table->string('event', 24);
            $table->dateTime('cycle_at');
            $table->timestamps();
            $table->unique(['subscription_id', 'event', 'cycle_at'], 'chapa_notice_cycle_unique');
            $table->foreign('subscription_id')->references('id')->on('subscriptions')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('chapa_subscription_notices');
    }
};
