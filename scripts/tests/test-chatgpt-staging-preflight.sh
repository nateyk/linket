#!/usr/bin/env bash
# Network-free staging preflight safety regressions. Run before any real connection.
set -euo pipefail
script="scripts/staging/check-chatgpt-oauth.sh"
[[ -f "$script" ]] || { echo 'Missing staging preflight script' >&2; exit 1; }
bash -n "$script"

assert_fails_with() {
  local expected="$1" expected_host="$2" url="$3" actual output
  output="$(LINKET_STAGING_HOST="$expected_host" bash "$script" "$url" 2>&1)" && {
    echo "Expected the staging preflight to fail: $expected" >&2
    exit 1
  }
  [[ "$output" == *"$expected"* ]] || {
    printf 'Wrong failure: expected [%s], got [%s]\n' "$expected" "$output" >&2
    exit 1
  }
}

# These paths must fail before attempting curl or requiring jq.
assert_fails_with 'Set LINKET_STAGING_HOST' '' 'https://staging.example.com/mcp'
assert_fails_with 'Production and loopback hosts are forbidden' 'link.et' 'https://link.et/mcp'
assert_fails_with 'Production and loopback hosts are forbidden' 'www.link.et' 'https://www.link.et/mcp'
assert_fails_with 'Production and loopback hosts are forbidden' 'localhost' 'https://localhost/mcp'

# The deployment workflow's isolated QA host passes the host guard without network access.
stub_dir="$(mktemp -d)"
trap 'rm -rf "$stub_dir"' EXIT
cat >"$stub_dir/curl" <<'CURL'
#!/usr/bin/env bash
printf 'STAGING_HOST_ACCEPTED_BY_GUARD\\n' >&2
exit 97
CURL
cat >"$stub_dir/jq" <<'JQ'
#!/usr/bin/env bash
exit 0
JQ
chmod +x "$stub_dir/curl" "$stub_dir/jq"
if output="$(PATH="$stub_dir:$PATH" LINKET_STAGING_HOST=linket.agrigebeya.com bash "$script" https://linket.agrigebeya.com/mcp 2>&1)"; then
  echo 'Expected the network stub to stop the accepted staging host' >&2
  exit 1
fi
[[ "$output" == *'STAGING_HOST_ACCEPTED_BY_GUARD'* ]] || {
  printf 'The QA host was rejected before the stubbed network call: [%s]\\n' "$output" >&2
  exit 1
}
assert_fails_with 'hostname must match LINKET_STAGING_HOST' 'staging.example.com' 'https://foreign.example.com/mcp'
assert_fails_with 'Resource must be an HTTPS origin followed by /mcp' 'staging.example.com' 'http://staging.example.com/mcp'
assert_fails_with 'Resource must be an HTTPS origin followed by /mcp' 'staging.example.com' 'https://staging.example.com/other'
printf 'PASS: staging preflight refuses missing host, production/loopback, foreign host, HTTP and wrong paths before any network call.\n'
