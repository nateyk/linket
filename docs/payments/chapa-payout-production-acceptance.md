# Chapa payout production acceptance

This is an operator checklist, not authorization to send or retry a transfer. Do not mark a release production-ready solely because GitHub CI passes. Existing historical test records must not be silently repaired or excluded from accounting.

## 1. Release gates

- Merge only with PHP/MySQL, frontend, CodeScene and coverage checks passing. Deploy the SHA-locked artifact using the standard release workflow, including migrations.
- In cPanel verify `readlink -f ~/linket/current`, `php artisan chapa:doctor` and `php artisan schedule:list`. Confirm the scheduler runs every minute and marketplace reconciliation every ten minutes.
- Run `php artisan marketplace:reconcile --audit-only`. Debits must equal credits; signed creator balances must not be negative. This is not an independent proof of provider settlement.
- Run `php artisan marketplace:audit-independent --json` and, if a complete validated provider export is available, run it with `--evidence=/path/to/export.json`. Record blockers rather than modifying data to obtain a pass. Do not publish customer details or credentials.
- Inspect the admin Withdrawals filter "Needs investigation" and existing withdrawal review's Provider monitoring section. An unbound historical transfer must show unknown merchant context, not inferred live/test identity.

## 2. Acceptance matrix

| Scenario | Required evidence |
| --- | --- |
| New supported bank or wallet | Confirm active provider catalog, approved destination, minimum/maximum and applicable provider fees. Never assume a missing bank recipient name is permitted. |
| Admin approval | Reservation already exists; no transfer POST yet. |
| Dispatch | One merchant reference, one attempt, bound credential context, signed callback outcome recorded. |
| Pending or queued | Withdrawal remains processing; reservation exists and neither terminal journal exists. |
| Retryable verification failure | Safe error code, increasing verification backoff, no new transfer POST or balance change. |
| Unknown status | Unconfirmed error, no financial mutation. |
| Stale pending | Needs investigation after 60 minutes or three consecutive failed verification checks; keep funds reserved. |
| Verified success | Same original reference, approved amount/currency/recipient and applicable charge rules; one disbursement journal and no release journal. |
| Verified terminal failure | One release journal and no disbursement journal. |
| Repeat verification | No additional terminal journal or notification financial effect. |
| Refund after sale | Verify creator liability, fee reversal, available balance or deficit; no unbacked withdrawal. |
| Concurrent requests | Verify real MySQL contention and rollback, no duplicate sends or overdrawn reserved balance. |

## 3. Live acceptance

Only an authorized operator may perform a new controlled payout. First check the existing pending Dashen withdrawal using its original reference. Do not create a replacement to test verification. Confirm its final provider outcome and actual destination credit separately. Record timestamps, masked destination, method, amount/currency, merchant and provider references, mode, approved fee allocation, terminal journal counts and final balance. Never paste API keys or full account numbers into tickets.

For each enabled provider, obtain a separate operator-approved live test and verify receipt; a provider unavailable in the authenticated catalog is not accepted. Simulate failed and delayed outcomes in automated tests, not by deliberately duplicating live payments. If a transfer remains pending beyond the review threshold, investigate with Chapa using its original reference; no time-based automatic refund.

## 4. Signoff

Record release SHA, CI result, scheduler evidence, ledger audit, independent provider evidence, provider-specific live settlement evidence and concurrent MySQL test result. Historical test inconsistencies can be documented separately, but do not treat uncertain historical funds as resolved or silently overwrite them. Missing evidence is an explicit blocker, not a successful acceptance. The read-only audit commands do not authorize transfers.
