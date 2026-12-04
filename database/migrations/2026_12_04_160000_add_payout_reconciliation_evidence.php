<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('storefront_payout_intents', function (Blueprint $table): void {
            $table->unsignedInteger('verification_failures')->default(0);
            $table->timestamp('next_verification_at')->nullable();
            $table->index(['status', 'next_verification_at'], 'payout_verification_due_idx');
        });

        Schema::create('storefront_payout_verification_events', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('payout_intent_id')->index();
            $table->string('source', 24);
            $table->string('outcome', 32);
            $table->string('intent_status', 32);
            $table->unsignedBigInteger('approved_amount_cents');
            $table->string('currency', 12);
            $table->string('merchant_mode', 8)->nullable();
            $table->unsignedBigInteger('provider_amount_cents')->nullable();
            $table->unsignedBigInteger('provider_charge_cents')->nullable();
            $table->string('error_code', 40)->nullable();
            $table->unsignedSmallInteger('http_status')->nullable();
            $table->timestamp('next_verification_at')->nullable();
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('storefront_payout_verification_events');
        Schema::table('storefront_payout_intents', function (Blueprint $table): void {
            $table->dropIndex('payout_verification_due_idx');
            $table->dropColumn(['verification_failures', 'next_verification_at']);
        });
    }
};
