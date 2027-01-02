#!/usr/bin/env bash
# Invoked only by the protected QA workflow over pinned SSH.
# The workflow prefixes validated, single-quoted assignments to stdin.
set +x
set -euo pipefail
umask 077
unset HISTFILE
die() { printf '%s\n' "$1" >&2; exit 1; }

[[ "${EXPECTED_SHA:-}" =~ ^[a-f0-9]{40}$ && "${PHP_BIN:-}" =~ ^[A-Za-z0-9_./-]+$ ]] || die "Invalid QA release arguments."
[[ "${BOT_TOKEN:-}" =~ ^[0-9]{5,16}:[A-Za-z0-9_-]{20,100}$ ]] || die "Missing or invalid dedicated QA token."
[[ -n "${HOME:-}" ]] || die "Missing QA home."
root="$HOME/linket"
cd "$root/current"
exec 9>"$root/.deploy.lock"
flock -n 9 || die "Deployment in progress."
[[ "$(pwd -P)" == "$(realpath "$root/current")" && "$(cat RELEASE_SHA)" == "$EXPECTED_SHA" ]] || die "Exact QA release mismatch."
envfile="$root/shared/.env"
cachefile="$(pwd -P)/bootstrap/cache/config.php"
[[ -f "$envfile" && ! -L "$envfile" && "$(realpath .env)" == "$(realpath "$envfile")" ]] || die "Unexpected shared environment path."
[[ -f "$cachefile" && ! -L "$cachefile" ]] || die "Expected generated QA config cache is missing."

work="$(mktemp -d "$root/shared/.telegram-qa-provision.XXXXXX")"
rollback=0
cleanup() {
  rc=$?
  trap - EXIT
  if (( rollback )); then
    if ! mv -f "$work/original.env" "$envfile" || ! mv -f "$work/original.cache" "$cachefile"; then
      printf '%s\n' "QA rollback failed; protected backups retained on host." >&2
      exit 1
    fi
    printf '%s\n' "QA environment and config cache restored; webhook state not assumed." >&2
  fi
  rm -rf -- "$work"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 1' INT TERM
printf '%s' "$PREFLIGHT_SCRIPT_B64" | base64 -d > "$work/preflight.php"
export PREFLIGHT_REFERENCES_B64
preflight() {
  "$PHP_BIN" "$work/preflight.php" > "$work/preflight.json" 2>/dev/null || die "QA isolation preflight failed."
  "$PHP_BIN" -r '
    $r=json_decode(file_get_contents($argv[1]),true);
    if (!is_array($r) || ($r["ok"]??false)!==true ||
        ($r["revision"]??"")!==$argv[2] ||
        count($r["checks"]??[])!==13 ||
        in_array(false,$r["checks"],true)) exit(1);
  ' "$work/preflight.json" "$EXPECTED_SHA" 2>/dev/null || die "QA preflight evidence mismatch."
}
preflight
"$PHP_BIN" -r '
  require "vendor/autoload.php"; $app=require "bootstrap/app.php";
  $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
  if (config("app.url")!=="https://linket.agrigebeya.com" ||
      $app->getCachedConfigPath()!==$argv[1] ||
      config("telegram-access.qa_only")) exit(1);
' "$cachefile" >/dev/null 2>&1 || die "QA cache path, origin, or activation state is unexpected."

cp -p "$envfile" "$work/original.env"
cp -p "$cachefile" "$work/original.cache"
# Only the four dedicated QA variables change. Verify decoded dotenv
# equivalence for every other value before committing the candidate.
awk '!/^[[:space:]]*(export[[:space:]]+)?TELEGRAM_ACCESS_QA_(ENABLED|BOT_TOKEN|BOT_USERNAME|WEBHOOK_SECRET)[[:space:]]*=/' "$envfile" > "$work/candidate.env"
secret="$("$PHP_BIN" -r 'echo bin2hex(random_bytes(32));')"
[[ "$secret" =~ ^[a-f0-9]{64}$ ]] || die "Webhook secret generation failed."
printf '\nTELEGRAM_ACCESS_QA_ENABLED=true\nTELEGRAM_ACCESS_QA_BOT_TOKEN=%s\nTELEGRAM_ACCESS_QA_BOT_USERNAME=LinketAccessQA_2027_bot\nTELEGRAM_ACCESS_QA_WEBHOOK_SECRET=%s\n' "$BOT_TOKEN" "$secret" >> "$work/candidate.env"
unset BOT_TOKEN secret
"$PHP_BIN" -r '
  require "vendor/autoload.php";
  $old=Dotenv\Dotenv::parse(file_get_contents($argv[1]));
  $new=Dotenv\Dotenv::parse(file_get_contents($argv[2]));
  if (($old["APP_URL"]??"")!=="https://linket.agrigebeya.com") exit(1);
  $keys=["TELEGRAM_ACCESS_QA_ENABLED","TELEGRAM_ACCESS_QA_BOT_TOKEN","TELEGRAM_ACCESS_QA_BOT_USERNAME","TELEGRAM_ACCESS_QA_WEBHOOK_SECRET"];
  if (!in_array(strtolower($old[$keys[0]]??"false"),["false","(false)","0",""],true)) exit(1);
  foreach (array_slice($keys,1) as $k) if (($old[$k]??"")!=="") exit(1);
  if (($new[$keys[0]]??"")!=="true" || ($new[$keys[2]]??"")!=="LinketAccessQA_2027_bot") exit(1);
  foreach ($keys as $k) { unset($old[$k],$new[$k]); }
  ksort($old); ksort($new); if ($old!==$new) exit(1);
' "$work/original.env" "$work/candidate.env" >/dev/null 2>&1 || die "Candidate env safety check failed; existing QA credentials were not replaced."
chmod --reference="$envfile" "$work/candidate.env"
rollback=1
mv -f "$work/candidate.env" "$envfile"
"$PHP_BIN" artisan config:cache >/dev/null 2>&1 || die "QA configuration cache could not be rebuilt."

# Confirm the app, merchant, and distinct test bot through the already-reviewed
# command. No provider responses, credentials or URLs are printed.
"$PHP_BIN" artisan telegram-access:configure-qa-webhook >/dev/null 2>&1 || die "Dedicated QA webhook was not verified."
preflight
rollback=0
printf '%s\n' "QA webhook configured and verified; exact release and 13 isolation checks passed."
