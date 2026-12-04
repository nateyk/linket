# Independent Chapa marketplace settlement reconciliation

This audit is **read-only**. It compares stored Linket orders, refunds, payout intents and ledger journals against independently obtained Chapa evidence. It does not initiate checkout, send transfers, release held balances, update orders or enable payouts.

## Run the audit

With an authorized database connection:

```bash
php artisan marketplace:audit-independent --json
```

An audit without external evidence fails closed, even if internal journals balance. The scheduled `marketplace:reconcile` command performs operational reconciliation and is **not** a substitute for this independent check.

Export complete Chapa payment, refund and payout records for the same scope and cutoff. Do not use Linket UI totals as independent evidence. Normalize ETB to integer cents and save the export outside the repository, with strict file permissions:

```json
{
  "schema_version": 1,
  "scope": "complete_marketplace_history",
  "chapa_payments": [
    {"reference": "merchant-payment-ref", "amount_cents": 100000, "currency": "ETB", "status": "success"}
  ],
  "chapa_refunds": [
    {"reference": "merchant-refund-ref", "amount_cents": 40000, "currency": "ETB", "status": "completed"}
  ],
  "chapa_payouts": [
    {"reference": "merchant-payout-ref", "amount_cents": 50000, "currency": "ETB", "status": "success"}
  ]
}
```

Those are sample values, not provider records. Lists must reflect the complete provider history in scope.

```bash
php artisan marketplace:audit-independent --evidence=/secure/private/chapa-reconciliation.json --json
```

## Optional offline CSV workflow (ETB)

Export genuine provider records from Chapa and manually map the columns to the normalized format below. This is **not** automatic recognition of the provider's raw CSV or Excel layout. Preserve the original exports separately and include every in-scope merchant reference, across relevant merchant profiles; do not manufacture records from Linket's database. If any reference is ambiguous or the provider history is incomplete, stop and investigate rather than attest to completeness.

Place three files in a private directory outside the repository and public web root: `payments.csv`, `refunds.csv` and `payouts.csv`. Each requires this exact header:

```csv
reference,amount_major,currency,status
```

Example payment row (synthetic only): `merchant-payment-ref,1000.25,ETB,success`. Amounts are ETB major units, not cents; the importer converts them to integer cents without floating point. Currency must be ETB, references must be copied exactly, and status is normalized to lowercase. A genuinely empty group must still have a header-only file; a missing file is not an empty export. Each file is limited to 5 MiB. Use the JSON workflow for other currencies or larger exports within its documented limit.

```bash
chmod 700 "$HOME/chapa-evidence"
chmod 600 "$HOME/chapa-evidence/"*.csv
php artisan marketplace:audit-independent \
  --csv-directory="$HOME/chapa-evidence" --complete-history --json
```

Supply `--complete-history` only after checking the original provider export's scope and completeness. It is an operator declaration, not cryptographic proof of origin. The command rejects mixed JSON/CSV options and incomplete file sets. It still reports discrepancies and never authorizes live transfers.

## Interpretation

The command checks references, amounts, currency, final status and corresponding journals; identifies provider-only records and unmatched Linket records; and blocks sign-off on duplicate references, inconsistent sums, malformed evidence, missing tables, negative liabilities or incomplete provider exports. Provider secrets and receiving-account details must never appear in log output.

A successful command result means **candidate for manual review**, not approval for live Chapa transfers. An authorized operator must validate the source of the Chapa export, examine any exceptions and approve live-payout activation separately.
