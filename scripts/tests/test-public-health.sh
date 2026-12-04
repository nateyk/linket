#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cat > "$tmp/curl" <<'CURL'
#!/usr/bin/env bash
printf '%s\n' "$@" > "$HEALTH_ARGS"
printf '%s' "${HEALTH_STATUS:-200}"
exit "${HEALTH_EXIT:-0}"
CURL
chmod +x "$tmp/curl"
export PATH="$tmp:$PATH" HEALTH_ARGS="$tmp/args"
probe=scripts/release/check-public-health.sh
bash "$probe" https://example.test/up
grep -Fxq -- '--retry-all-errors' "$HEALTH_ARGS"
grep -Fxq -- '--retry-max-time' "$HEALTH_ARGS"
grep -Fxq -- '--connect-timeout' "$HEALTH_ARGS"
grep -Fxq -- '=https' "$HEALTH_ARGS"
! grep -Eq '^(-k|--insecure)$' "$HEALTH_ARGS"
if HEALTH_EXIT=35 bash "$probe" https://example.test/up; then exit 1; fi
if HEALTH_STATUS=302 bash "$probe" https://example.test/up; then exit 1; fi
if HEALTH_STATUS=503 bash "$probe" https://example.test/up; then exit 1; fi
if bash "$probe" http://example.test/up; then exit 1; fi
grep -Fq 'bash scripts/release/check-public-health.sh' .github/workflows/deploy-production.yml
echo "PASS: bounded verified HTTPS probe and fail-closed status contract"
