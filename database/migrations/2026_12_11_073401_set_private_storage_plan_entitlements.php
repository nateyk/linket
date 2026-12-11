<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        if (!DB::getSchemaBuilder()->hasTable('products')) {
            return;
        }

        foreach (DB::table('products')->where('free', true)->get() as $plan) {
            $benefits = json_decode($plan->storefront_benefits ?? '{}', true) ?: [];
            $benefits['max_private_storage_bytes'] = 1073741824;
            DB::table('products')->where('id', $plan->id)->update([
                'storefront_benefits' => json_encode($benefits),
                'updated_at' => now(),
            ]);
        }

        $pro = DB::table('products')->where('name', 'Pro')->first();
        if ($pro) {
            $benefits = json_decode($pro->storefront_benefits ?? '{}', true) ?: [];
            $benefits['max_private_storage_bytes'] = 21474836480;
            DB::table('products')->where('id', $pro->id)->update([
                'storefront_benefits' => json_encode($benefits),
                'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        if (!DB::getSchemaBuilder()->hasTable('products')) {
            return;
        }

        foreach (DB::table('products')->where('free', true)->orWhere('name', 'Pro')->get() as $plan) {
            $benefits = json_decode($plan->storefront_benefits ?? '{}', true) ?: [];
            unset($benefits['max_private_storage_bytes']);
            DB::table('products')->where('id', $plan->id)->update([
                'storefront_benefits' => json_encode($benefits),
                'updated_at' => now(),
            ]);
        }
    }
};
