<?php

use App\CreatorServices\ServiceCategoryCatalog;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

return new class extends Migration
{
    /**
     * Add the built-in service catalog without replacing admin-managed data.
     */
    public function up(): void
    {
        $categoryPosition = (int) DB::table('service_categories')->max('position') + 1;
        $catalogIndex = 0;
        $featuredCategories = [
            'Graphics & Design',
            'Digital Marketing',
            'Programming & Tech',
            'AI Services',
        ];

        foreach (ServiceCategoryCatalog::categories() as $name => $subcategories) {
            $slug = Str::slug($name);
            $categoryId = DB::table('service_categories')
                ->where('slug', $slug)
                ->value('id');

            if ($categoryId === null) {
                $now = now();
                $categoryId = DB::table('service_categories')->insertGetId([
                    'name' => $name,
                    'slug' => $slug,
                    'description' => null,
                    'featured' => in_array($name, $featuredCategories, true),
                    'add_to_menu' => $catalogIndex < 4,
                    'status' => 'active',
                    'position' => $categoryPosition++,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            $subcategoryPosition = (int) DB::table('service_subcategories')
                ->where('service_category_id', $categoryId)
                ->max('position') + 1;

            foreach ($subcategories as $subcategoryName) {
                $subcategorySlug = Str::slug($subcategoryName);
                $exists = DB::table('service_subcategories')
                    ->where('service_category_id', $categoryId)
                    ->where('slug', $subcategorySlug)
                    ->exists();

                if ($exists) {
                    continue;
                }

                $now = now();
                DB::table('service_subcategories')->insert([
                    'service_category_id' => $categoryId,
                    'name' => $subcategoryName,
                    'slug' => $subcategorySlug,
                    'description' => null,
                    'featured' => false,
                    'add_to_menu' => false,
                    'status' => 'active',
                    'position' => $subcategoryPosition++,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            $catalogIndex++;
        }
    }

    /**
     * Keep taxonomy rows on rollback because services or admin edits may
     * depend on them after deployment. Removing them could orphan live data.
     */
    public function down(): void
    {
        // Intentionally non-destructive.
    }
};
