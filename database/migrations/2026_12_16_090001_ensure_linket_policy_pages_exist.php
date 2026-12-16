<?php

use Common\Core\Install\CreateDefaultCustomPages;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('custom_pages')) {
            app(CreateDefaultCustomPages::class)->execute();
        }
    }

    public function down(): void
    {
        // Published policy pages must survive an application rollback.
    }
};
