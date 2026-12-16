<?php

namespace Database\Seeders;

use App\CreatorServices\Models\ServiceCategory;
use App\CreatorServices\Models\ServiceSubcategory;
use App\CreatorServices\ServiceCategoryCatalog;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class ServiceCategoriesSeeder extends Seeder
{
    public function run(): void
    {
        $categoryPosition = (int) ServiceCategory::query()->max('position') + 1;
        $catalogIndex = 0;

        foreach (ServiceCategoryCatalog::categories() as $name => $subcategories) {
            $slug = Str::slug($name);
            $category = ServiceCategory::query()->firstOrCreate(
                ['slug' => $slug],
                [
                    'name' => $name,
                    'description' => null,
                    'featured' => in_array($name, [
                        'Graphics & Design',
                        'Digital Marketing',
                        'Programming & Tech',
                        'AI Services',
                    ], true),
                    'add_to_menu' => $catalogIndex < 4,
                    'status' => 'active',
                    'position' => $categoryPosition,
                ],
            );
            if ($category->wasRecentlyCreated) {
                $categoryPosition++;
            }

            $subcategoryPosition = (int) $category->subcategories()->max('position') + 1;

            foreach ($subcategories as $subcategoryName) {
                $subcategory = ServiceSubcategory::query()->firstOrCreate(
                    [
                        'service_category_id' => $category->id,
                        'slug' => Str::slug($subcategoryName),
                    ],
                    [
                        'name' => $subcategoryName,
                        'description' => null,
                        'featured' => false,
                        'add_to_menu' => false,
                        'status' => 'active',
                        'position' => $subcategoryPosition,
                    ],
                );
                if ($subcategory->wasRecentlyCreated) {
                    $subcategoryPosition++;
                }
            }

            $catalogIndex++;
        }
    }
}
