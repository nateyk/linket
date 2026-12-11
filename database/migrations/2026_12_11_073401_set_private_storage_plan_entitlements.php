<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        if (
            !DB::getSchemaBuilder()->hasTable('products')
            || !DB::getSchemaBuilder()->hasColumn('products', 'system_key')
        ) {
            return;
        }

        foreach (['free' => 1073741824, 'pro' => 21474836480] as $systemKey => $defaultLimit) {
            $plan = DB::table('products')->where('system_key', $systemKey)->first();
            if (!$plan) {
                continue;
            }

            $benefits = json_decode($plan->storefront_benefits ?? '{}', true);
            if (!is_array($benefits) || array_key_exists('max_private_storage_bytes', $benefits)) {
                continue;
            }

            $benefits['max_private_storage_bytes'] = $defaultLimit;
            DB::table('products')->where('id', $plan->id)->update([
                'storefront_benefits' => json_encode($benefits),
                'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        // Plan benefits are administrator-managed and cannot be safely reversed.
    }
};
