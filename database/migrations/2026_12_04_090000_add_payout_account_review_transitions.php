<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('digital_product_payout_methods', function (Blueprint $table): void {
            $table->unsignedInteger('review_version')->default(1);
            $table->string('creator_rejection_reason', 500)->nullable();
        });

        Schema::create('payout_account_transitions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('payout_method_id')->constrained('digital_product_payout_methods')->cascadeOnDelete();
            $table->unsignedBigInteger('creator_id');
            $table->string('change', 24);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payout_account_transitions');
        Schema::table('digital_product_payout_methods', function (Blueprint $table): void {
            $table->dropColumn(['review_version', 'creator_rejection_reason']);
        });
    }
};
