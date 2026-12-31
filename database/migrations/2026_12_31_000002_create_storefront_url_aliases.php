<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // These rows only serialize writers; they do not reserve a URL.
        Schema::create('public_slug_locks', function (Blueprint $table) {
            $table->string('back_half', 255)->primary();
        });

        Schema::create('storefront_url_aliases', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('store_id')->index();
            $table->unsignedBigInteger('domain_id')->default(0);
            $table->string('back_half', 255);
            $table->timestamp('expires_at')->index();
            $table->unique(['domain_id', 'back_half']);
            $table->index(['back_half', 'expires_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('storefront_url_aliases');
        Schema::dropIfExists('public_slug_locks');
    }
};
