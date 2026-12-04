<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('admin_notification_incidents', function (Blueprint $table): void {
            $table->id();
            $table->string('kind', 48);
            $table->string('active_key', 48)->nullable()->unique();
            $table->timestamp('opened_at');
            $table->timestamp('resolved_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('admin_notification_incidents');
    }
};
