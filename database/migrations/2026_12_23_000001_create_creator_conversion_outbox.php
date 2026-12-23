<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('digital_products', function (Blueprint $table): void {
            $table->timestamp('first_listed_at')->nullable()->index();
        });

        // Existing approvals may have been public. Treat them conservatively as
        // previously listed so deploying this change cannot create false firsts.
        DB::table('digital_products')->whereNotNull('approved_at')
            ->update(['first_listed_at' => DB::raw('approved_at')]);
        // Older approved rows may predate the approval timestamp.
        DB::table('digital_products')->where('status', 'approved')->whereNull('first_listed_at')
            ->update(['first_listed_at' => DB::raw('COALESCE(updated_at, created_at, CURRENT_TIMESTAMP)')]);

        Schema::create('creator_first_listings', function (Blueprint $table): void {
            $table->unsignedInteger('user_id')->primary();
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->timestamp('listed_at');
        });
        DB::table('creator_first_listings')->insertUsing(['user_id', 'listed_at'],
            DB::table('digital_products')->whereNotNull('first_listed_at')->whereNotNull('user_id')
                ->select('user_id')->selectRaw('MIN(first_listed_at)')->groupBy('user_id'));

        Schema::create('creator_conversion_consents', function (Blueprint $table): void {
            $table->unsignedInteger('user_id')->primary();
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->string('grant_hash', 64);
            $table->text('client_id')->nullable();
            $table->string('measurement_id', 40)->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
        });

        Schema::create('creator_publication_authorizations', function (Blueprint $table): void {
            $table->foreignId('product_id')->primary()->constrained('digital_products')->cascadeOnDelete();
            $table->unsignedInteger('user_id');
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->string('grant_hash', 64);
            $table->timestamp('created_at');
        });

        Schema::create('creator_conversion_events', function (Blueprint $table): void {
            $table->id();
            $table->unsignedInteger('user_id');
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->string('event_name', 64);
            $table->string('status', 20)->default('pending');
            $table->timestamp('occurred_at');
            $table->timestamp('processed_at')->nullable();
            $table->unique(['user_id', 'event_name']);
            $table->index(['status', 'occurred_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('creator_conversion_events');
        Schema::dropIfExists('creator_publication_authorizations');
        Schema::dropIfExists('creator_conversion_consents');
        Schema::dropIfExists('creator_first_listings');
        Schema::table('digital_products', function (Blueprint $table): void {
            $table->dropIndex(['first_listed_at']);
            $table->dropColumn('first_listed_at');
        });
    }
};
