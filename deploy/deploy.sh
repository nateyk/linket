#!/usr/bin/env bash
# Atomic Linket deploy — called from GitHub Actions over SSH.
# Usage:
#   bash ~/linket/deploy/deploy.sh \
#     --release-id="20260820-143000-a6fb0e1d" \
#     --artifact="releases/20260820-143000-a6fb0e1d.tar.gz" \
#     [--php-binary="php"] [--health-url="https://linket.example/up"] [--keep-releases=5]
#
# Preconditions (fail closed):
#   - DEPLOY_PATH is ~/linket (or $DEPLOY_PATH env override)
#   - artifact is a tar.gz uploaded by CI for the exact SHA being deployed
#   - shared/.env exists, shared/storage exists with correct perms
#   - php >=8.2, required extensions present
#
# Guarantees:
#   - Concurrency protected via flock on $DEPLOY_PATH/.deploy.lock
#   - Migration runs BEFORE symlink switch; failure aborts without touching current
#   - health failure auto-rolls back to previous release, then exits non-zero
#   - Never deletes current or previous release during cleanup
set -euo pipefail

# ---------- args ----------
RELEASE_ID=""
EXPECTED_SHA=""
ARTIFACT=""
PHP_BIN="${PHP_BINARY:-php}"
NODE_BIN="${NODE_BINARY:-}"
HEALTH_URL="${APP_URL:-}/up"
KEEP_RELEASES="${KEEP_RELEASES:-5}"
LINK_PUBLIC_HTML="${LINK_PUBLIC_HTML:-false}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --release-id=*) RELEASE_ID="${1#*=}" ; shift ;;
    --expected-sha=*) EXPECTED_SHA="${1#*=}"; shift ;;
    --release-id)  RELEASE_ID="$2"; shift 2 ;;
    --artifact=*)   ARTIFACT="${1#*=}"; shift ;;
    --artifact)     ARTIFACT="$2"; shift 2 ;;
    --php-binary=*) PHP_BIN="${1#*=}"; shift ;;
    --php-binary)   PHP_BIN="$2"; shift 2 ;;
    --node-binary=*) NODE_BIN="${1#*=}"; shift ;;
    --node-binary)   NODE_BIN="$2"; shift 2 ;;
    --health-url=*) HEALTH_URL="${1#*=}"; shift ;;
    --health-url)   HEALTH_URL="$2"; shift 2 ;;
    --keep-releases=*) KEEP_RELEASES="${1#*=}"; shift ;;
    --keep-releases)   KEEP_RELEASES="$2"; shift 2 ;;
    --link-public-html) LINK_PUBLIC_HTML="true"; shift ;;
    *) echo "Unknown arg: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "$RELEASE_ID" ]]; then echo "Missing --release-id" >&2; exit 2; fi
if [[ -z "$ARTIFACT" ]]; then echo "Missing --artifact" >&2; exit 2; fi
[[ "$EXPECTED_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "Full --expected-sha is required" >&2; exit 2; }

DEPLOY_PATH="${DEPLOY_PATH:-$HOME/linket}"
# Allow caller to pass absolute artifact or relative to DEPLOY_PATH
if [[ "$ARTIFACT" != /* ]]; then ARTIFACT="$DEPLOY_PATH/$ARTIFACT"; fi

RELEASES="$DEPLOY_PATH/releases"
SHARED="$DEPLOY_PATH/shared"
CURRENT="$DEPLOY_PATH/current"
LOCK="$DEPLOY_PATH/.deploy.lock"
RELEASE_DIR="$RELEASES/$RELEASE_ID"

log() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] $*" ; }
fail() { echo "DEPLOY FAIL: $*" >&2; exit 1; }

# ---------- lock ----------
mkdir -p "$DEPLOY_PATH" "$RELEASES" "$SHARED"
exec 9>"$LOCK"
if ! flock -n 9; then
  fail "Another deployment is in progress (flock $LOCK held). Concurrency guard triggered."
fi
log "Lock acquired: $LOCK"

# ---------- preflight ----------
log "Preflight — PHP=$PHP_BIN  DEPLOY_PATH=$DEPLOY_PATH  RELEASE_ID=$RELEASE_ID  ARTIFACT=$ARTIFACT"

if ! command -v "$PHP_BIN" >/dev/null 2>&1; then fail "PHP binary not found: $PHP_BIN (set PHP_BINARY env)"; fi
PHP_VER="$($PHP_BIN -r 'echo PHP_VERSION;' 2>&1)"
log "PHP $PHP_VER ($PHP_BIN)"
if ! $PHP_BIN -r 'exit(version_compare(PHP_VERSION, "8.2.0", ">=") ? 0 : 1);' 2>&1; then
  fail "PHP $PHP_VER < 8.2 required"
fi
# Read the complete module listing before matching individual extensions.
# With pipefail enabled, piping php -m to grep -q can report SIGPIPE when
# grep exits on the first match, falsely rejecting a healthy PHP install.
if ! PHP_MODULES="$("$PHP_BIN" -m 2>&1)"; then
  fail "Unable to inspect PHP extensions ($PHP_BIN -m)"
fi
for ext in pdo_mysql mbstring openssl fileinfo curl zip bcmath intl; do
  if ! grep -Eqi "^${ext}([[:space:]]|$)" <<< "$PHP_MODULES"; then
    # Preserve the existing fileinfo compatibility exception.
    if [[ "$ext" == "fileinfo" ]]; then continue; fi
    fail "PHP extension missing: $ext (php -m)"
  fi
done

# laraveldaily/laravel-invoices requires intl's NumberFormatter to render PDFs.
# Check the deploy CLI here; operators must also enable intl for the web PHP handler.
if ! "$PHP_BIN" -r 'exit(class_exists("NumberFormatter") ? 0 : 1);'; then
  fail "PHP NumberFormatter unavailable ($PHP_BIN): enable the intl extension for the deploy PHP binary and the web PHP handler"
fi

if [[ ! -f "$SHARED/.env" ]]; then fail "Shared env missing: $SHARED/.env — create from env.example per docs/production-operations.md"; fi
if [[ ! -e "$ARTIFACT" ]]; then fail "Artifact not found: $ARTIFACT"; fi

# record previous release for rollback (if any)
PREV_TARGET=""
if [[ -L "$CURRENT" ]]; then
  PREV_TARGET="$(readlink -f "$CURRENT" 2>&1 || readlink "$CURRENT" 2>&1 || echo "")"
  log "Current -> $PREV_TARGET"
else
  log "No current symlink yet (first deploy)"
fi
PREV_NAME="$(basename "$PREV_TARGET" 2>/dev/null || echo "")"

# ---------- verify exact release artifact BEFORE extraction, migration, or activation ----------
# Verification is performed a second time on the server after transfer.
VERIFIER="$DEPLOY_PATH/deploy/verify-release-artifact.sh"
[[ -f "$VERIFIER" ]] || fail "Missing release artifact verifier"
PHP_BINARY="$PHP_BIN" bash "$VERIFIER" "$ARTIFACT" "$EXPECTED_SHA" || fail "Release artifact did not pass integrity/provenance verification"

# ---------- extract ----------
if [[ -d "$RELEASE_DIR" ]]; then
  # idempotent re-run: remove partial previous attempt with same id (but never if it's current)
  if [[ "$RELEASE_DIR" == "$(readlink -f "$CURRENT" 2>/dev/null || echo "__none__")" ]]; then
    fail "RELEASE_ID $RELEASE_ID is already the live current — refusing to re-extract over live"
  fi
  log "Removing stale release dir from previous attempt: $RELEASE_DIR"
  rm -rf "$RELEASE_DIR"
fi
mkdir -p "$RELEASE_DIR"
log "Extracting artifact $ARTIFACT -> $RELEASE_DIR"
tar -xzf "$ARTIFACT" -C "$RELEASE_DIR" --strip-components=0 2>&1 | tail -n 20
# Some CI tarballs contain a top-level folder; normalize so artisan is at release root
if [[ ! -f "$RELEASE_DIR/artisan" && -f "$RELEASE_DIR"/*/artisan ]]; then
  log "Normalizing nested top-level directory in tarball"
  INNER="$(find "$RELEASE_DIR" -maxdepth 1 -type d -name "linket*" -o -name "release*" | head -1)"
  if [[ -n "$INNER" && -d "$INNER" ]]; then
    shopt -s dotglob
    mv "$INNER"/* "$RELEASE_DIR"/ 2>&1 | tail -n 5 || true
    rmdir "$INNER" 2>/dev/null || true
    shopt -u dotglob
  fi
fi
[[ -f "$RELEASE_DIR/artisan" ]] || fail "Artifact extraction did not produce artisan at $RELEASE_DIR/artisan"
if [[ -f "$RELEASE_DIR/RELEASE_SHA" ]]; then
  log "Artifact RELEASE_SHA=$(cat "$RELEASE_DIR/RELEASE_SHA" 2>&1 | head -1) (kept as audit trail)"
fi
# sanity: public/build must exist (artifact mode)
if [[ ! -f "$RELEASE_DIR/public/build/manifest.json" ]]; then
  fail "Verified artifact missing public/build/manifest.json"
  if command -v node >/dev/null 2>&1 && [[ -f "$RELEASE_DIR/package.json" ]]; then
    log "Attempting server-side npm ci && npm run build fallback (hybrid)"
    (cd "$RELEASE_DIR" && npm ci 2>&1 | tail -n 20 && npm run build 2>&1 | tail -n 40)
    [[ -f "$RELEASE_DIR/public/build/manifest.json" ]] || fail "Fallback npm build still missing public/build/manifest.json"
  else
    fail "public/build/manifest.json missing and no node fallback available — deploy artifact must contain built assets"
  fi
fi
if [[ ! -s "$RELEASE_DIR/scripts/dist/render-email.cjs" ]]; then
  fail "Verified artifact missing scripts/dist/render-email.cjs (React Email production renderer)"
fi

# ---------- resolve node for React Email ----------
RESOLVED_NODE=""
if [[ -n "${NODE_BIN:-}" && -x "$NODE_BIN" ]]; then
  RESOLVED_NODE="$NODE_BIN"
elif [[ -n "${NODE_BIN:-}" ]] && command -v "$NODE_BIN" >/dev/null 2>&1; then
  RESOLVED_NODE="$(command -v "$NODE_BIN")"
elif command -v node >/dev/null 2>&1; then
  RESOLVED_NODE="$(command -v node)"
else
  for candidate in \
    /opt/alt/alt-nodejs22/root/usr/bin/node \
    /opt/alt/alt-nodejs20/root/usr/bin/node \
    /opt/alt/alt-nodejs18/root/usr/bin/node \
    /opt/cpanel/ea-nodejs22/bin/node \
    /opt/cpanel/ea-nodejs20/bin/node \
    /opt/cpanel/ea-nodejs18/bin/node \
    /usr/local/bin/node \
    /usr/bin/node \
    "$DEPLOY_PATH/bin/node" \
    "$HOME/bin/node" \
    "$HOME/.local/bin/node"
  do
    if [[ -x "$candidate" ]]; then
      RESOLVED_NODE="$candidate"
      break
    fi
  done
  if [[ -z "$RESOLVED_NODE" ]]; then
    for nvm_node in "$HOME"/.nvm/versions/node/*/bin/node; do
      if [[ -x "$nvm_node" ]]; then
        RESOLVED_NODE="$nvm_node"
        break
      fi
    done
  fi
fi

if [[ -n "$RESOLVED_NODE" ]]; then
  NODE_BIN="$RESOLVED_NODE"
  log "Node.js $($NODE_BIN -v 2>&1 || echo "") ($NODE_BIN)"
  mkdir -p "$DEPLOY_PATH/bin"
  ln -sfn "$NODE_BIN" "$DEPLOY_PATH/bin/node"
  export PATH="$DEPLOY_PATH/bin:$PATH"
else
  log "WARNING: Node.js not detected on deploy host. Transactional emails will render via built-in HTML/text fallback until Node.js is configured."
fi

# ---------- secure storage BEFORE shared writes or Artisan ----------
# Extraction keeps public artifact modes. All subsequent generated files (including
# backups, config caches containing inline keys, and rollback caches) are owner-only.
umask 0077
PERMISSION_CHECKER="$DEPLOY_PATH/deploy/secure-storage.php"
[[ -f "$PERMISSION_CHECKER" && ! -L "$PERMISSION_CHECKER" ]] || fail "Missing deployment storage security checker"
secure_release() {
  "$PHP_BIN" "$PERMISSION_CHECKER" "$1" "$SHARED" || fail "Storage/key security checks failed; refusing release activation"
}
# ---------- shared links ----------
log "Linking shared files"
# .env
ln -sfn "$SHARED/.env" "$RELEASE_DIR/.env"
# storage (entire storage dir is shared — private product files + tus survive)
if [[ -L "$RELEASE_DIR/storage" || -d "$RELEASE_DIR/storage" ]]; then rm -rf "$RELEASE_DIR/storage"; fi
ln -sfn "$SHARED/storage" "$RELEASE_DIR/storage"
secure_release "$RELEASE_DIR"
if [[ -n "$PREV_TARGET" ]]; then
  secure_release "$PREV_TARGET"
fi
# Migrate legacy public/storage files to shared public root (one-time, idempotent)
if [[ -d "$RELEASE_DIR/public/storage" && ! -L "$RELEASE_DIR/public/storage" ]]; then
  log "Migrating legacy public/storage files to shared/storage/app/public (idempotent, preserve)"
  for sub in avatars link-images branding-images article-images; do
    if [[ -d "$RELEASE_DIR/public/storage/$sub" ]]; then
      mkdir -p "$SHARED/storage/app/public/$sub"
      # copy without overwriting existing shared files
      if command -v rsync >/dev/null 2>&1; then
        rsync -a --ignore-existing "$RELEASE_DIR/public/storage/$sub/" "$SHARED/storage/app/public/$sub/" 2>&1 | tail -n 5 || true
      else
        # Preserve public file modes despite the restrictive deployment umask.
        cp -rpn "$RELEASE_DIR/public/storage/$sub"/* "$SHARED/storage/app/public/$sub/" 2>&1 | tail -n 5 || true
      fi
      count_src=$(find "$RELEASE_DIR/public/storage/$sub" -type f 2>/dev/null | wc -l | tr -d ' ')
      count_dst=$(find "$SHARED/storage/app/public/$sub" -type f 2>/dev/null | wc -l | tr -d ' ')
      log " migrated $sub: src $count_src -> shared $count_dst"
    fi
  done
  # also handle any top-level files in public/storage (e.g., custom-code)
  if ls "$RELEASE_DIR/public/storage"/* >/dev/null 2>&1; then
    for f in "$RELEASE_DIR/public/storage"/*; do
      [[ -f "$f" ]] || continue
      base=$(basename "$f")
      # skip .gitignore/.htaccess
      if [[ "$base" == ".gitignore" || "$base" == ".htaccess" ]]; then continue; fi
      if [[ ! -f "$SHARED/storage/app/public/$base" ]]; then
        cp -pn "$f" "$SHARED/storage/app/public/$base" 2>&1 | tail -n 5 || true
        log " migrated top-level $base to shared"
      fi
    done
  fi
fi
# Ensure public/storage is a symlink to shared public root (idempotent, survives releases)
if [[ -L "$RELEASE_DIR/public/storage" || -d "$RELEASE_DIR/public/storage" ]]; then rm -rf "$RELEASE_DIR/public/storage"; fi
ln -sfn "$SHARED/storage/app/public" "$RELEASE_DIR/public/storage"
log "public/storage -> $SHARED/storage/app/public (canonical persistent)"

# vendor fallback (hybrid) — only if artifact somehow lacks vendor
if [[ ! -d "$RELEASE_DIR/vendor" ]]; then
  fail "Verified artifact missing vendor; refusing server-side dependency rebuild"
  (cd "$RELEASE_DIR" && composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction 2>&1 | tail -n 40)
  [[ -d "$RELEASE_DIR/vendor" ]] || fail "composer install fallback failed to create vendor/"
fi

# ---------- immutable Vite asset continuity (before migration or activation) ----------
# The web server's DocumentRoot follows current/public. A previously loaded
# browser may request an older lazy chunk after the symlink swap. Keep a
# bounded union of native manifests on both candidate and rollback target.
VITE_RETENTION="$DEPLOY_PATH/deploy/retain-vite-assets.php"
[[ -f "$VITE_RETENTION" && ! -L "$VITE_RETENTION" ]] || fail "Missing Vite retention helper"
"$PHP_BIN" "$VITE_RETENTION" "$RELEASES" "$RELEASE_DIR" "$PREV_TARGET" "$KEEP_RELEASES" candidate-only || fail "Vite asset continuity checks failed before migrations"

# ---------- pre-migration backup (mandatory; abort if unavailable) ----------
BACKUP_FILE=""
command -v mysqldump >/dev/null 2>&1 || fail "mysqldump is required before production migration"
if command -v mysqldump >/dev/null 2>&1; then
  # parse DB creds from shared env (without exposing password in logs)
  DB_HOST="$(grep -E '^DB_HOST=' "$SHARED/.env" 2>/dev/null | cut -d= -f2- | tail -1 | tr -d '\"'\'' ' || echo "127.0.0.1")"
  DB_PORT="$(grep -E '^DB_PORT=' "$SHARED/.env" 2>/dev/null | cut -d= -f2- | tail -1 | tr -d '\"'\'' ' || echo "3306")"
  DB_DB="$(grep -E '^DB_DATABASE=' "$SHARED/.env" 2>/dev/null | cut -d= -f2- | tail -1 | tr -d '\"'\'' ' || echo "")"
  DB_USER="$(grep -E '^DB_USERNAME=' "$SHARED/.env" 2>/dev/null | cut -d= -f2- | tail -1 | tr -d '\"'\'' ' || echo "")"
  DB_PASS="$(grep -E '^DB_PASSWORD=' "$SHARED/.env" 2>/dev/null | cut -d= -f2- | tail -1 | tr -d '\"'\'' ' || echo "")"
  if [[ -n "$DB_DB" && -n "$DB_USER" ]]; then
    mkdir -p "$DEPLOY_PATH/backups"
    BACKUP_FILE="$DEPLOY_PATH/backups/pre-${RELEASE_ID}.sql.gz"
    log "Creating pre-migration backup $BACKUP_FILE (mysqldump --single-transaction --quick)"
    # Use MYSQL_PWD to avoid password on cmdline
    if MYSQL_PWD="$DB_PASS" mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" --single-transaction --quick "$DB_DB" | gzip -c > "$BACKUP_FILE" 2>&1; then
      [[ -s "$BACKUP_FILE" ]] && gzip -t "$BACKUP_FILE" || fail "Backup failure blocks deployment: invalid or empty archive"
      sha256sum "$BACKUP_FILE" 2>&1 | head -1 | log 2>&1 || true
      log "Backup OK: $(du -h "$BACKUP_FILE" 2>&1 | awk '{print $1}')  $(sha256sum "$BACKUP_FILE" 2>&1 | awk '{print $1}' | cut -c1-16)..."
    else
      log "Backup failure blocks deployment"
      rm -f "$BACKUP_FILE" 2>/dev/null || true
      BACKUP_FILE=""
      fail "Backup failure blocks deployment"
    fi
  else
    fail "Backup failure blocks deployment: missing database credentials"
  fi
else
  fail "Backup failure blocks deployment: mysqldump unavailable"
fi

# ---------- pre-migration health (no DB writes) ----------
log "Pre-migration health check in $RELEASE_DIR"
if ! (cd "$RELEASE_DIR" && $PHP_BIN artisan deploy:health --pre 2>&1 | tail -n 30); then
  log "Pre-migration health reported WARN — inspecting but continuing (health --pre is advisory)"
fi

# ---------- migrate (BEFORE symlink switch) ----------
log "Running migrations in $RELEASE_DIR"
set +e
(cd "$RELEASE_DIR" && $PHP_BIN artisan migrate --force --no-interaction 2>&1)
MIGRATE_RC=$?
if [[ $MIGRATE_RC -eq 0 ]]; then
  # Migrations can mutate cached state (e.g. the settings cache); make sure
  # the live app never serves stale cached values after a migration.
  (cd "$RELEASE_DIR" && $PHP_BIN artisan cache:clear --no-interaction 2>&1 | tail -n 3)

  # Use the real Composer-autoloaded namespace (matches CI). A failed
  # seeder is a deployment failure; never let a subsequent command mask it.
  log "Running UploadBackendsSeeder to configure upload type backends"
  (cd "$RELEASE_DIR" && "$PHP_BIN" artisan db:seed --class='Common\Database\Seeders\UploadBackendsSeeder' --force --no-interaction 2>&1 | tail -n 10)
  UPLOAD_SEED_RC=$?
  if [[ $UPLOAD_SEED_RC -ne 0 ]]; then
    MIGRATE_RC=$UPLOAD_SEED_RC
  fi
  # Never provision optional test creators or synthetic Pro payment records
  # during production deployment. These are separate, explicit test-only
  # operations; an existing test-account email must not block a safe release.
  # Clear settings cache again after deployment seeders update settings
  (cd "$RELEASE_DIR" && $PHP_BIN artisan cache:forget settings.public 2>&1 | tail -n 3 || true)
fi
set -e
if [[ $MIGRATE_RC -ne 0 ]]; then
  log "MIGRATE FAILED (exit $MIGRATE_RC) — aborting, current unchanged"
  log "Release dir kept at $RELEASE_DIR for forensics; previous current still live"
  # do not switch symlink, do not cleanup this failed release
  exit $MIGRATE_RC
fi
log "Migrations OK"

# ---------- caches (inside new release, before activation) ----------
log "Building optimized caches in new release"
(cd "$RELEASE_DIR" && $PHP_BIN artisan optimize 2>&1 | tail -n 20)
(cd "$RELEASE_DIR" && $PHP_BIN artisan event:cache 2>&1 | tail -n 20 || true)
# view cache is included in optimize, but also explicit:
(cd "$RELEASE_DIR" && $PHP_BIN artisan view:cache 2>&1 | tail -n 5 || true)
# Consume the entire command before printing a short preview. Piping a live
# artisan process to head under pipefail can kill it with a broken pipe (255/141).
ROUTE_LIST_LOG="$(mktemp)"
if (cd "$RELEASE_DIR" && "$PHP_BIN" artisan route:list >"$ROUTE_LIST_LOG" 2>&1); then
  head -n 5 "$ROUTE_LIST_LOG"
else
  tail -n 40 "$ROUTE_LIST_LOG" >&2
  rm -f "$ROUTE_LIST_LOG"
  fail "Route listing smoke check failed before activation"
fi
rm -f "$ROUTE_LIST_LOG"
# Verify canonical public storage symlink (persistent, created above)
if [[ -L "$RELEASE_DIR/public/storage" ]]; then
  target=$(readlink "$RELEASE_DIR/public/storage" 2>&1)
  log "public/storage symlink verified -> $target"
  if [[ "$target" != "$SHARED/storage/app/public" && "$target" != "../storage/app/public" ]]; then
    log "WARN: public/storage points to unexpected $target (expected $SHARED/storage/app/public)"
  fi
  # ensure target exists and is not broken
  if [[ ! -e "$RELEASE_DIR/public/storage" ]]; then
    log "WARN: public/storage symlink is broken -> $target (shared target may be missing)"
  fi
else
  log "WARN: public/storage symlink missing, attempting artisan storage:link"
  if (cd "$RELEASE_DIR" && $PHP_BIN artisan storage:link 2>&1 | tail -n 10); then
    log "storage:link created"
  else
    log "storage:link reported issue — checking"
    [[ -L "$RELEASE_DIR/public/storage" ]] || log "WARN: public/storage still missing after storage:link"
  fi
  # Force correct target if artisan created wrong relative link
  if [[ -L "$RELEASE_DIR/public/storage" ]]; then
    cur=$(readlink "$RELEASE_DIR/public/storage")
    if [[ "$cur" != "$SHARED/storage/app/public" && "$cur" != "../storage/app/public" ]]; then
      log "Correcting public/storage -> $SHARED/storage/app/public (was $cur)"
      rm -rf "$RELEASE_DIR/public/storage"
      ln -sfn "$SHARED/storage/app/public" "$RELEASE_DIR/public/storage"
    fi
  fi
fi
# assert private product prefix is NOT inside public
if [[ -d "$RELEASE_DIR/storage/app/digital-products" ]]; then
  : # correct shared location via symlink
  log "Private product storage correctly under storage/app/digital-products (shared)"
fi
if [[ -d "$RELEASE_DIR/public/digital-products" ]]; then
  log "WARN: public/digital-products exists — private files must not be under public/"
fi

# ---------- activate atomically (temp symlink + mv -Tf for same-filesystem atomic rename) ----------
secure_release "$RELEASE_DIR"
if [[ -n "$PREV_TARGET" ]]; then
  secure_release "$PREV_TARGET"
fi
# Only now add the candidate assets to the rollback target. A failed preflight,
# migration or optimized cache build must not modify the live build directory.
"$PHP_BIN" "$VITE_RETENTION" "$RELEASES" "$RELEASE_DIR" "$PREV_TARGET" "$KEEP_RELEASES" both || fail "Vite rollback asset preparation failed before activation"
log "Activating release atomically: $RELEASE_DIR -> $CURRENT (via temp symlink + mv -Tf)"
# atomic_swap creates a temp symlink on the same filesystem and renames it over the live symlink
# mv -Tf is atomic on POSIX when source and target are on same mount
ln -s "$RELEASE_DIR" "$CURRENT.next"
# use -Tf to atomically replace symlink target without dereferencing
mv -Tf "$CURRENT.next" "$CURRENT"

# optional cPanel public_html symlink (same atomic technique)
if [[ "$LINK_PUBLIC_HTML" == "true" ]]; then
  PH="$HOME/public_html"
  if [[ -e "$PH" && ! -L "$PH" ]]; then
    log "WARN: $PH exists and is not a symlink — skipping LINK_PUBLIC_HTML (resolve manually per §6.3)"
  else
    log "Linking $PH -> $CURRENT/public (atomic)"
    ln -s "$CURRENT/public" "$PH.next"
    mv -Tf "$PH.next" "$PH"
  fi
fi

# ---------- post-activation: queue restart ----------
# Only touch Horizon when actually running redis queues; otherwise plain queue:restart.
QUEUE_CONN="$(grep -E '^QUEUE_CONNECTION=' "$SHARED/.env" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d "\"'" || true)"
log "Restarting queue workers for new code (QUEUE_CONNECTION=${QUEUE_CONN:-unknown})"
if [[ "${QUEUE_CONN,,}" == "redis" ]]; then
  if (cd "$CURRENT" && $PHP_BIN artisan horizon:terminate 2>&1 | tail -n 10); then
    log "horizon:terminate OK (Supervisor will restart)"
  else
    log "horizon:terminate failed — trying queue:restart fallback"
    (cd "$CURRENT" && $PHP_BIN artisan queue:restart 2>&1 | tail -n 5 || true)
  fi
else
  (cd "$CURRENT" && $PHP_BIN artisan queue:restart 2>&1 | tail -n 3 || true)
fi

# ---------- post-activation health (gates rollback) ----------
HEALTH_RC=0
log "Post-activation health — curl $HEALTH_URL"
if [[ -n "$HEALTH_URL" && "$HEALTH_URL" != "/up" ]]; then
  if ! curl -fsS --retry 3 --retry-delay 2 --max-time 10 "$HEALTH_URL" 2>&1 | head -n 20; then
    log "HEALTH FAIL: curl $HEALTH_URL did not return 2xx"
    HEALTH_RC=1
  else
    log "HTTP health OK"
  fi
else
  log "HEALTH_URL not set or is /up placeholder — skipping HTTP check (set APP_URL env in deploy job)"
fi

log "Running deploy:health --post in $CURRENT"
if ! (cd "$CURRENT" && $PHP_BIN artisan deploy:health --post 2>&1 | tail -n 40); then
  log "deploy:health --post reported failure"
  HEALTH_RC=1
fi

if [[ $HEALTH_RC -ne 0 ]]; then
  log "POST-ACTIVATION HEALTH FAILED — rolling back to $PREV_TARGET"
  if [[ -n "$PREV_TARGET" && -d "$PREV_TARGET" ]]; then
    secure_release "$PREV_TARGET"
    ln -s "$PREV_TARGET" "$CURRENT.next"
    mv -Tf "$CURRENT.next" "$CURRENT"
    (cd "$CURRENT" && $PHP_BIN artisan optimize 2>&1 | tail -n 5 || true)
    secure_release "$PREV_TARGET"
    (cd "$CURRENT" && $PHP_BIN artisan horizon:terminate 2>&1 | tail -n 5 || (cd "$CURRENT" && $PHP_BIN artisan queue:restart 2>&1 | tail -n 5 || true))
    log "Rollback complete — current now -> $PREV_TARGET; failed release kept at $RELEASE_DIR for forensics"
  else
    log "No previous release to rollback to (first deploy failed) — current remains at failed release for inspection"
  fi
  exit 1
fi
log "Post-activation health OK"

# ---------- cleanup ----------
log "Cleanup — keeping last $KEEP_RELEASES releases (never deleting current or previous)"
# List releases sorted newest first (by mtime of directory)
# Guard: never rm current target or PREV_NAME
CURRENT_NAME="$(basename "$(readlink -f "$CURRENT" 2>/dev/null || echo "")")"
KEEP="$KEEP_RELEASES"
if [[ "$KEEP" -lt 3 ]]; then KEEP=3; fi
# Build keep set
KEEP_SET=("$CURRENT_NAME")
if [[ -n "$PREV_NAME" ]]; then KEEP_SET+=("$PREV_NAME"); fi
# newest KEEP - len(KEEP_SET) additional (already counting current+prev)
EXTRA_KEEP=$((KEEP - ${#KEEP_SET[@]}))
if [[ $EXTRA_KEEP -lt 0 ]]; then EXTRA_KEEP=0; fi
# collect all release names newest-first
# NOTE: no process substitution — /dev/fd is unavailable in some cPanel containers
RELEASES_TMP="$(mktemp)"
ls -1t "$RELEASES" 2>/dev/null | grep -E '^[0-9]{8}-' > "$RELEASES_TMP" || true
ALL_RELEASES=()
while IFS= read -r name; do [[ -n "$name" ]] && ALL_RELEASES+=("$name"); done < "$RELEASES_TMP"
rm -f "$RELEASES_TMP"
KEPT=0
for name in "${ALL_RELEASES[@]}"; do
  # do we keep it?
  keep=false
  for k in "${KEEP_SET[@]}"; do [[ "$name" == "$k" ]] && keep=true && break; done
  if $keep; then continue; fi
  if [[ $KEPT -lt $EXTRA_KEEP ]]; then
    KEEP_SET+=("$name")
    KEPT=$((KEPT+1))
    continue
  fi
  # candidate for deletion — but never if it's current/prev
  should_delete=true
  for k in "${KEEP_SET[@]}"; do [[ "$name" == "$k" ]] && should_delete=false && break; done
  if $should_delete; then
    # Additional guard: never delete if still referenced by current
    CANDIDATE="$RELEASES/$name"
    if [[ "$CANDIDATE" == "$(readlink -f "$CURRENT" 2>/dev/null || echo "__none__")" ]]; then
      log "Skipping cleanup of $name (is current)"
      continue
    fi
    log "Cleaning old release: $CANDIDATE"
    rm -rf "$CANDIDATE"
  fi
done
log "Cleanup done — remaining releases: $(ls -1 "$RELEASES" 2>&1 | tr '\n' ' ')"

# ---------- record meta ----------
log "Recording DEPLOY_META"
cat > "$RELEASE_DIR/DEPLOY_META" <<EOF
release_id=$RELEASE_ID
artifact=$ARTIFACT
deployed_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)
php_version=$PHP_VER
prev_release=$PREV_NAME
backup_file=${BACKUP_FILE:-none}
health_url=$HEALTH_URL
EOF
if [[ -f "$RELEASE_DIR/RELEASE_SHA" ]]; then
  log "RELEASE_SHA=$(cat "$RELEASE_DIR/RELEASE_SHA" 2>&1 | head -1)"
fi
cat "$RELEASE_DIR/DEPLOY_META" 2>&1 | tail -n 10

log "DEPLOY SUCCESS — $RELEASE_ID is now live at $CURRENT"
log "Verify: curl -fsS $HEALTH_URL && $PHP_BIN $CURRENT/artisan deploy:health --post && $PHP_BIN $CURRENT/artisan horizon:status"
