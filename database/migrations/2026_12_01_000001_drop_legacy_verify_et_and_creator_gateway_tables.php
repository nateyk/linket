<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const LEGACY_TABLES = [
        'verify_et_webhook_deliveries',
        'telegram_payment_reviews',
        'direct_payment_verifications',
        'creator_payment_method_audits',
        'creator_payment_methods',
        'direct_payment_methods',
        'creator_verification_allowances',
        'commission_accruals',
        'commission_invoices',
        'subscription_renewal_reminders',
        'pro_subscription_payments',
        'creator_chapa_gateways',
    ];

    private const STOREFRONT_ORDER_COLUMNS = [
        'creator_payment_method_id',
        'payment_reference',
        'payment_account_snapshot',
        'payment_access_token_hash',
        'payment_expires_at',
        'verification_attempts',
        'last_counted_attempt_key',
    ];

    public function up(): void
    {
        if (Schema::hasTable('storefront_orders')) {
            $this->dropOrderColumnsSafely();
        }

        Schema::disableForeignKeyConstraints();
        try {
            foreach (self::LEGACY_TABLES as $table) {
                Schema::dropIfExists($table);
            }
        } finally {
            Schema::enableForeignKeyConstraints();
        }
    }

    public function down(): void
    {
        // Legacy Verify.et and scattered creator gateway tables are intentionally
        // unrecoverable after switching Linket to unified Platform Chapa flows.
    }

    private function dropOrderColumnsSafely(): void
    {
        $existing = array_values(array_filter(
            self::STOREFRONT_ORDER_COLUMNS,
            static fn (string $column): bool => Schema::hasColumn('storefront_orders', $column),
        ));

        if ($existing === []) {
            return;
        }

        $foreignKeysToDrop = $this->dependentNames(Schema::getForeignKeys('storefront_orders'), $existing);
        $indexesToDrop = $this->dependentNames(Schema::getIndexes('storefront_orders'), $existing);

        Schema::table('storefront_orders', function (Blueprint $table) use ($foreignKeysToDrop, $indexesToDrop, $existing): void {
            foreach ($foreignKeysToDrop as $fkName) {
                $table->dropForeign($fkName);
            }
            foreach ($indexesToDrop as $indexName) {
                $table->dropIndex($indexName);
            }
            $table->dropColumn($existing);
        });
    }
    /**
     * @param array<int, array<string, mixed>> $constraints
     * @param list<string> $columns
     * @return list<string>
     */
    private function dependentNames(array $constraints, array $columns): array
    {
        $names = [];
        foreach ($constraints as $constraint) {
            if (($constraint['primary'] ?? false) === true) {
                continue;
            }

            if (array_intersect($constraint['columns'] ?? [], $columns) !== [] && ! empty($constraint['name'])) {
                $names[] = $constraint['name'];
            }
        }

        return $names;
    }
};
