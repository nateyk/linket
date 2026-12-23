<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('blog_articles', function (Blueprint $table) {
            $table->string('language', 2)->default('en');
            $table->string('translation_key', 191)->nullable();
            $table->unique(['translation_key', 'language'], 'blog_translation_language_unique');
        });
    }

    public function down(): void
    {
        Schema::table('blog_articles', function (Blueprint $table) {
            $table->dropUnique('blog_translation_language_unique');
            $table->dropColumn(['translation_key', 'language']);
        });
    }
};
