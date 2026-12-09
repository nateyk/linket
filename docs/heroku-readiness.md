# Linket on Heroku

Use an isolated Heroku app for the deployment trial. Give it a separate application key, MySQL database, and persistent Redis instance. Use synthetic accounts, orders, and uploads. Keep billing and outgoing email disabled for the initial boot.

## Build and processes

Use a Cedar app on the Heroku-24 stack. Add the Classic buildpacks in this order:

1. `heroku/nodejs` runs the existing `npm run build` script, which creates the Vite manifest and the bundled React Email renderer.
2. `heroku/php` installs the locked Composer dependencies and provides the Apache launcher.

The `Procfile` defines the web server, a Horizon worker for the `mail` and `default` queues, and a single Laravel scheduler. Start with one dyno for each process during the trial. Check the actual PHP version and extensions in the first build. Compare the runtime against the PHP 8.4 CI baseline and confirm `pdo_mysql`, `pcntl`, and `posix` are loaded.

## Config vars

Set secrets through Heroku config vars for the trial app. Use the trial app's own HTTPS URL and a newly generated Laravel `APP_KEY`. Use dedicated MySQL and Redis credentials and verify TLS for both connections. Laravel reads the MySQL URL from `DB_URL`, so map the provider's connection URL to that key and account for credential rotation.

| Config var | Initial value |
| --- | --- |
| `APP_ENV` | `production` |
| `APP_DEBUG` | `false` |
| `APP_URL` | Trial app HTTPS URL |
| `APP_KEY` | Trial-specific Laravel key |
| `LOG_CHANNEL` | `stderr` |
| `DB_CONNECTION` | `mysql` |
| `DB_URL` | Trial MySQL connection URL |
| `QUEUE_CONNECTION` | `redis` |
| `REDIS_CLIENT` | `predis` |
| `REDIS_URL` | Trial Redis TLS connection URL |
| `REDIS_TLS_CA_FILE` | Optional path to the Redis provider's trusted PEM bundle for Predis |
| `REDIS_QUEUE_RETRY_AFTER` | `120`, longer than Horizon's 90-second worker timeout |
| `CACHE_STORE` | `redis` |
| `REDIS_CACHE_DB` | `1`, separate from queue database `0` |
| `SESSION_DRIVER` | `redis` |
| `HORIZON_MAX_PROCESSES` | `2` for the initial worker sizing |
| `BILLING_ENABLED` | `false` |
| `OUTGOING_EMAIL_ENABLED` | `false` |

Use a Redis plan with persistence and confirm it supports separate queue and cache databases. Keep the queue database isolated from cache flushes. Run the migrations against the trial database before starting the worker and clock.

If Predis reports a certificate verification failure, obtain the CA bundle through an authenticated provider channel and give every dyno access to it outside the public directory. Set `REDIS_TLS_CA_FILE` to that path and use the hostname in the provider's TLS URL. Verify the default and cache connections from the dyno before testing Horizon. If the provider cannot supply a trusted certificate chain, use a persistent Redis provider with a verifiable chain.

## Trial acceptance

1. Confirm the build includes `public/build/manifest.json` and `scripts/dist/render-email.cjs`. Verify `/up` serves successfully over HTTPS.
2. Confirm `php artisan horizon:status` reports Horizon running, a synthetic job completes, and the scheduler heartbeat advances. Restart the worker and verify that it resumes processing jobs. Run `php artisan linket:production-preflight --strict` after the first scheduler heartbeat.
3. Configure a restricted outbound mail destination for the OTP trial. Measure the time from requesting a synthetic code to receiving it.
4. Test public images with an R2 public bucket. Verify the separate, authenticated cPanel storage connection for private files before testing downloads. Exercise upload, worker and web restarts, authorized download, and denied download. The local TUS directory in the web process is temporary.
5. Compare web latency and errors from the same client network, job wait time, memory use, and expected monthly charges before a DNS cutover.
