# Linket production operations

## Required environment and HTTPS

Production must use a dedicated environment file or platform secret store. At minimum:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://linket.example
SESSION_SECURE_COOKIE=true
SESSION_HTTP_ONLY=true
SESSION_SAME_SITE=lax
SESSION_ENCRYPT=true
DISABLE_CSRF=false
IS_DEMO_SITE=false
```

Terminate TLS at the application server or a controlled reverse proxy, redirect HTTP to HTTPS, and enable HSTS only after HTTPS has been verified for the application and every supported custom domain.

Set `TRUSTED_PROXIES` to the exact proxy IPs or CIDR ranges allowed to supply forwarded headers. Do not use `*` in production. If the application is not behind a proxy, leave it unset. Ensure the origin server is not publicly reachable around the proxy.

### PHP intl prerequisite for PDF invoices

The subscription invoice endpoint uses `laraveldaily/laravel-invoices`, whose PDF template needs the PHP `intl` extension and the `NumberFormatter` class. Before deploying PHP 8.4, enable `intl` in cPanel's PHP extensions for **both** the website's PHP handler (PHP-FPM or equivalent) and the command-line PHP binary used by the deploy job.

Check the deployment CLI with:

```bash
php -r 'var_export(extension_loaded("intl") && class_exists("NumberFormatter")); echo PHP_EOL;'
```

Expect `true`. Also verify the web PHP handler has the extension enabled, because a passing CLI check does **not** prove the website has it. The deployment preflight refuses to activate a new release if its CLI PHP lacks `NumberFormatter`. Enabling it on the existing host does not require changing invoice database records or re-running a payment.

## Queue and Horizon

Use Redis for queues and cache in production:

```dotenv
APP_ENV=production
APP_DEBUG=false
QUEUE_CONNECTION=redis
QUEUE_WORKER_MODE=horizon
CACHE_STORE=redis
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_DB=0
REDIS_CACHE_DB=1
HORIZON_PREFIX=linket_horizon:
```

On cPanel, use the socket path supplied by the host instead of assuming TCP. Laravel supports a Unix socket with `REDIS_HOST=/home/<cpanel-user>/tmp/redis.sock` and `REDIS_PORT=0`; verify that exact connection with the application CLI before selecting Redis for queues.

Install `deploy/supervisor/linket-horizon.conf.example` as a Supervisor program after replacing the application path and Unix user. Keep `QUEUE_WORKER_MODE=horizon`, reload Supervisor, then verify `php artisan horizon:status` reports an active process. Horizon handles both the `mail` and `default` queues; receipt emails, Chapa renewal reminders, and payment-dispute notifications use those queues (`mail` for email channel, `default` for database channel). Dispute notification jobs must never refund, release files, or mark payments verified.

For cPanel hosts without a persistent process manager, use the documented bounded fallback: set `QUEUE_WORKER_MODE=bounded-cron` and install this single cron entry for the application user. Replace `<cpanel-user>` with the account name and use the verified `flock` path. The project preflight accepts this mode, but the mode setting alone does not install the cron entry; verify the entry and its sanitized run status separately.

```cron
* * * * * /bin/flock -n /home/<cpanel-user>/linket/shared/storage/framework/queue-worker.lock /opt/alt/php84/usr/bin/php /home/<cpanel-user>/linket/current/artisan queue:work --queue=default,mail --stop-when-empty --max-jobs=100 --max-time=55 --sleep=3 >> /dev/null 2>&1
```

The worker drains `default` first and then `mail`; the host-local lock prevents overlapping runs. Laravel checks the time limit between jobs. Monitor `failed_jobs` and queue age when using this fallback.

During deployment, run migrations (including `storefront_payment_disputes` lifecycle/events) and rebuild application caches. Horizon installations use `php artisan horizon:terminate`; bounded cron workers exit after the current bounded run and use the `current` symlink on their next invocation.

Safe local (DDEV) mirror — do not apply these host values to production:

```dotenv
QUEUE_CONNECTION=redis
REDIS_HOST=redis
REDIS_PORT=6379
HORIZON_PREFIX=linket_horizon:
MAIL_MAILER=smtp
```

Verify locally with `ddev redis-cli ping`, `ddev artisan horizon` (or `queue:work redis --queue=mail,default`), `ddev artisan queue:failed`, and `ddev artisan schedule:list` before promoting the same operational checks to the target environment.

## Scheduler

Install one cron entry for the web server user:

```cron
* * * * * cd /var/www/linket && /usr/bin/php artisan schedule:run >> /dev/null 2>&1
```

Use the same verified PHP 8.4 executable for deploy, cron and manual Artisan maintenance. On the current cPanel host this is `/opt/alt/php84/usr/bin/php`; do not rely on the shell's default PHP version. For GeoIP updates use the command-specific memory limit and staged updater described in [location analytics setup](analytics-location-setup.md).

The scheduler records a health heartbeat every minute. Chapa renewal reminders, grace-period transitions, and subscription expiry run hourly with overlap and single-server protection.

## Private product storage

Digital product uploads use the private `digitalProductFiles` upload type. In production:

- use a private filesystem disk; never expose the digital-product prefix through a public web root;
- for S3-compatible storage, block public bucket access and keep `USE_PRESIGNED_S3_URLS=true`;
- grant the application only the object operations it needs for its configured prefix;
- verify a signed Linket download succeeds, while the underlying object URL and an expired or modified Linket URL fail;
- alert on missing objects referenced by active download entitlements.

There is currently no automated orphan-product-upload pruning command. Do not run blanket storage deletion. Add a dry-run inventory and retention policy before enabling cleanup in production.

## Backup and restore

Back up the database and private product storage as one recovery set. Use encrypted, access-controlled backups outside the application host and enable object versioning when the storage provider supports it.

- Run database backups at least daily and before every schema deployment.
- Retain enough point-in-time history to recover delayed payment or deletion mistakes.
- Record backup timestamps, sizes, checksums, and completion status.
- Perform a restore drill into an isolated environment before launch and on a recurring schedule.
- After restore, reconcile paid orders, payment transactions, fee snapshots, earnings ledger entries, refunds, entitlements, and referenced product objects before reopening traffic.

A backup is not considered verified until an isolated restore boots, migrations report no unexpected pending work, and a protected test download can be completed.

## Outgoing mail

In **Admin → Settings → Email → Outgoing**, configure SMTP credentials and a sender address your provider has authorized. Then open **Admin → Transactions** and use **Send test email**. Confirm it is marked sent in **Admin → Logs → Outgoing email**.

## Payment checks

Use **Admin → Transactions** to check pending or failed Chapa attempts, Horizon state, failed jobs, scheduler heartbeat, and recent signed webhook outcomes. The Chapa signing secret remains configured only in **Admin → Settings → Subscriptions** or `CHAPA_WEBHOOK_SECRET`; never place it in source control or logs.

Before enabling live payments:

- complete the full purchase journey in Chapa sandbox using success, pending, failed, cancelled, and duplicate callback scenarios;
- confirm webhook signatures are rejected when missing or invalid;
- confirm verified amount, currency, and returned transaction reference match the stored pending transaction;
- confirm duplicate callbacks produce one paid transaction, one fulfilled order, one earnings credit, one set of entitlements, one receipt dispatch, and one Purchase event per entitled pixel;
- confirm Free and Pro purchases persist the configured fee basis points at checkout and later plan changes do not alter historical orders;
- test partial and full refund snapshots, entitlement revocation, and payout availability reconciliation.

Logs may contain internal payout/order identifiers, gateway references, status, amount, currency, and safe failure codes. They must not contain webhook secrets, access tokens, buyer recovery tokens, bank or mobile destinations, full gateway payloads, or private file URLs.

## Executable deployment checklist

Run this sequence on the **target** host (or release candidate) before opening traffic. The preflight command is read-only and never prints secrets.

### 1. Backup (before migrate)

```bash
# Database dump — store encrypted off-host with timestamp + checksum
mysqldump --single-transaction --routines --triggers "$DB_DATABASE" \
  | gzip -c > "/backups/linket-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
sha256sum "/backups/linket-"*.sql.gz | tail -1

# Private product objects — sync or snapshot the private disk/prefix
# Keep this backup paired with the DB dump as one recovery set.
```

### 2. Build and install

```bash
composer install --prefer-dist --no-interaction
npm ci
php artisan test --compact --filter='PaymentDispute|Chapa|ProductionPreflight|PaymentRecovery'
composer audit
npm audit
npm run build
composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction
```

### 3. Migrate and activate

```bash
php artisan down --retry=60 --secret="$DEPLOY_SECRET"
php artisan migrate --force --no-interaction
php artisan optimize
php artisan linket:production-preflight --strict --json
# Expect overall Result PASS (or ok:true). Investigate every required FAIL.
php artisan horizon:terminate
# Supervisor/systemd restarts Horizon workers for mail + default queues.
php artisan horizon:status
php artisan schedule:list
php artisan up
```

### 4. Smoke after traffic

```bash
php artisan linket:production-preflight --strict
php artisan queue:failed
# Confirm Admin → Transactions payment health: failed jobs, scheduler heartbeat,
# and Chapa callback and settlement status.
```

### 5. Rollback

Keep the previous release artifact and the pre-deployment database + private-storage backup until the gate passes.

```bash
php artisan down --retry=60 --secret="$DEPLOY_SECRET"
# Point the web root / symlink at the previous release artifact
composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction
php artisan optimize
php artisan horizon:terminate
php artisan horizon:status
php artisan linket:production-preflight --strict
php artisan up
```

Do not automatically roll back a migration after new production writes. Prefer a forward fix. Restore the database only as a coordinated incident action with matching private-storage state, because restoring one without the other can orphan entitlements or downloadable objects.

## Sentry release and scheduler verification

Set `SENTRY_REACT_DSN` in the server-only shared `.env` to the **linket-react** client DSN before deploying the separate-project configuration. Keep the existing Laravel DSN pointed at **linket-laravel**. The React DSN is intentionally public at runtime through `logging.sentry_public`; it must not be a Sentry auth token. With no React DSN, browser instrumentation stays disabled rather than sending events to the Laravel project. Set `SENTRY_TRACES_SAMPLE_RATE=0.1` initially for Laravel performance monitoring; the SDK defaults to no trace sampling when this value is unset, and an explicit zero remains an opt-out. React currently samples at 20% when its DSN is configured. Set `SENTRY_ENVIRONMENT=qa` on QA and `SENTRY_ENVIRONMENT=production` on production so browser and Laravel events use the same explicit environment. Use approved QA telemetry with explicit QA environment tagging (dedicated QA projects if available), or leave its DSNs unset. Never copy server auth tokens to a browser or QA environment. Rebuild Laravel configuration using the existing deployment procedure, then exercise ordinary read-only page navigation and verify fresh browser spans in the expected project and Laravel request spans in the expected backend project.

Production CI artifacts include the verified full `RELEASE_SHA`. Both Laravel and React report this revision through `config('sentry.release')`; it takes precedence over a stale shared `SENTRY_RELEASE` environment value. The common provider must not force a release placeholder over the root application configuration. Older cached configs may still contain `xx`; rebuild the config cache on the correct deployed artifact. Outside artifact-based deployments set `SENTRY_RELEASE` to the actual revision.

Run `php artisan linket:production-preflight --json` from the actual serving release with its normal deployment PHP binary. The Sentry checks are advisory and disclose no DSN, credential, or raw invalid value. They report DSN validity, distinct project IDs, backend sampling, release/artifact parity, and whether the telemetry environment is explicit. A mismatch means verify that the web document root resolves to the deployed `current/public`, `RELEASE_SHA` exists and is readable, and cached config was rebuilt from the correct shared environment/release. Check the public bootstrap release tag and presence/routing of the public React DSN without printing it. A passing configuration check does not prove delivery: confirm current spans in the expected Sentry environment and exact release for both projects before signing off telemetry. Compare page and API latency only after recent samples exist.

For QA, dispatch **Staging read-only preflight** from main after merging a diagnostic change, even before a new QA deployment. This workflow sends the current script over pinned SSH to the already deployed `~/linket/current`, using its installed PHP and dependencies. It reports the existing artifact revision and advisory `diagnostics.sentry`: only masked project matches, numeric sample rate, revision parity, explicit QA environment and CLI public-directory/cache checks. The original 13 isolation checks still control its exit status. Compare the CLI revision/config parity with the normal signed-out QA HTML bootstrap (DSN presence/project match and release tag only). The CLI public-directory check is not proof of the web server's document root. If CLI revision matches but HTTP bootstrap differs, inspect the host document root/current symlink, PHP web-handler config/opcache and response caching before changing telemetry settings. The project match checks use Linket's existing dedicated Laravel/React Sentry project IDs; if diagnostics for a different approved QA project are expected, verify that project separately.

Before approving a release, run the focused `ProductionSchedulerRegressionTest`, `GeoIpDatabaseUpdaterTest`, `SentryReleaseTest`, and `SentryProjectRoutingTest` plus all required CI checks. After an explicitly approved deployment, verify `linket:production-preflight --strict --json` and `schedule:list` with the production PHP binary. Observe Sentry production issues for at least 30 minutes (two leap-link cleanup intervals); verify no new LINKET-LARAVEL-E/F/G events, validate a successful staged GeoIP update and a new location event, and confirm reported release tags match the artifact SHA. Never resolve issues on the strength of CI alone.

Tinker is not installed. Use the preflight command, `schedule:list`, `migrate:status`, or approved read-only diagnostics instead.

## Production preflight command

```bash
php artisan linket:production-preflight
php artisan linket:production-preflight --strict   # production hosts
php artisan linket:production-preflight --json
php artisan deploy:health --post                   # complementary deploy.sh checks
```

Required checks include dispute migrations, Redis connectivity, queue driver, Horizon workers (when not sync), scheduler registration/heartbeat, Chapa configuration, storage writability, and failed payment job advisories.

## Deployment gate

Build and test the release candidate before removing development dependencies:

```bash
composer install --prefer-dist --no-interaction
npm ci
php artisan test
composer audit
npm audit
npm run build
```

Then deploy that source revision and its generated frontend assets:

```bash
composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction
php artisan migrate --force --no-interaction
php artisan optimize
php artisan linket:production-preflight --strict
php artisan route:list
php artisan horizon:terminate
php artisan horizon:status
php artisan schedule:list
```

Also verify writable ownership and least-privilege permissions for `storage` and `bootstrap/cache`, confirm no development `.env` or generated secret is in the release, and run `composer audit` plus the project JavaScript audit used by CI.

The release is not approved until a real browser and mobile viewport complete:

1. register and receive the default Free plan;
2. create a product and upload an allowed private file;
3. approve and copy its sell link;
4. complete Chapa checkout and callback verification;
5. confirm the immutable fee snapshot, Purchase event, entitlement, receipt, and signed download;
6. confirm the creator sees the same sale in Home, Orders, Customers, and payout data;
7. confirm another workspace cannot access the product, order, customer, payout, or download.
