#!/usr/bin/env bash
# Read-only public HTTP contract for the existing QA deployment workflow.
set -euo pipefail
umask 0077
export LC_ALL=C
fail() { printf 'QA Vite asset probe: %s\n' "$*" >&2; exit 1; }

phase="${1:-}"
origin="${2:-}"
origin="${origin%/}"
[[ "$origin" == https://linket.agrigebeya.com ]] || fail 'only the exact QA origin is permitted'
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
pattern='^assets/[A-Za-z0-9_-][A-Za-z0-9_.-]*-[A-Za-z0-9_-]{8,}\.(js|mjs)$'
executable='\.(php[0-9]?|phtml|phar|cgi|fcgi|pl|py|sh|shtml)(\.|$)'

asset_list() {
  jq -r --arg pattern "$pattern" --arg executable "$executable" '
    .[] | .file? | strings |
    select(test($pattern) and (test($executable; "i") | not))
  ' "$1" | sort -u
}

valid_asset() {
  [[ "$1" =~ $pattern ]] && [[ ! "${1,,}" =~ $executable ]]
}

# Disable user curl configuration, HTTPS only, no redirect follow. Require an
# actual executable JavaScript response, not a 200 HTML application shell.
js_digest() {
  local asset="$1" result code mime nonce
  valid_asset "$asset" || fail 'unsafe asset path'
  # A new query nonce on each request avoids a CDN cache hiding missing origin bytes.
  nonce="$(openssl rand -hex 16)"
  result="$(curl --disable --proto '=https' --silent --show-error \
    --header 'Cache-Control: no-cache' \
    --retry 3 --retry-delay 2 --retry-all-errors --connect-timeout 10 --max-time 30 \
    --output "$work/body" --write-out '%{http_code} %{content_type}' \
    -- "$origin/build/$asset?linket_qa_probe=$nonce")" || fail 'asset request failed'
  read -r code mime <<< "$result"
  [[ "$code" == 200 ]] || fail "expected HTTP 200 for $asset; received $code"
  mime="${mime,,}"
  case "${mime%%;*}" in
    application/javascript|text/javascript|application/x-javascript|application/ecmascript|text/ecmascript) ;;
    *) fail "expected JavaScript MIME type for $asset" ;;
  esac
  [[ -s "$work/body" ]] || fail "empty JavaScript response for $asset"
  sha256sum "$work/body" | cut -d' ' -f1
}

missing_path() {
  local nonce
  nonce="$(openssl rand -hex 16)"
  printf 'assets/linket-qa-retention-probe-%s.js\n' "$nonce"
}

require_missing() {
  local path="$1" status
  [[ "$path" =~ ^assets/linket-qa-retention-probe-[a-f0-9]{32}\.js$ ]] || fail 'unsafe missing probe path'
  status="$(curl --disable --proto '=https' --silent --show-error \
    --retry 3 --retry-delay 2 --retry-all-errors --connect-timeout 10 --max-time 30 \
    --output /dev/null --write-out '%{http_code}' -- "$origin/build/$path")" || fail 'absent asset request failed'
  [[ "$status" == 404 ]] || fail "missing JS must return HTTP 404; received $status"
}

case "$phase" in
  before)
    [[ $# -eq 5 ]] || fail 'before requires QA origin, previous manifest, candidate manifest, state path'
    asset_list "$3" > "$work/previous" || fail 'unable to read prior Vite manifest'
    asset_list "$4" > "$work/candidate" || fail 'unable to read candidate Vite manifest'
    [[ -s "$work/previous" && -s "$work/candidate" ]] || fail 'manifest has no eligible JavaScript paths'
    comm -23 "$work/previous" "$work/candidate" > "$work/changed"
    if [[ -s "$work/changed" ]]; then
      IFS= read -r asset < "$work/changed"
      echo "QA probe selected changed prior JS: $asset"
    else
      # A PHP-only rebuild may have identical Vite names. Still require
      # stable bytes, but do not claim a changed asset was tested.
      IFS= read -r asset < "$work/previous"
      echo "QA probe selected common JS (identical manifest paths): $asset"
    fi
    digest="$(js_digest "$asset")"
    missing="$(missing_path)"
    ! grep -Fxq "$missing" "$work/previous" "$work/candidate" || fail 'missing path collision'
    printf '%s\n%s\n%s\n' "$asset" "$digest" "$missing" > "$5"
    echo "QA pre-deploy JS HTTP 200 / SHA-256 $digest"
    ;;
  first)
    # The caller must establish that neither a current release nor successful
    # deployment history exists. Missing/broken current on an existing host is
    # a hard error in the workflow, never a reason to enter this branch.
    [[ $# -eq 4 ]] || fail 'first requires QA origin, candidate manifest, state path'
    asset_list "$3" > "$work/candidate" || fail 'unable to read candidate Vite manifest'
    [[ -s "$work/candidate" ]] || fail 'candidate manifest has no eligible JavaScript paths'
    missing="$(missing_path)"
    ! grep -Fxq "$missing" "$work/candidate" || fail 'missing path collision'
    printf 'FIRST_RELEASE\n%s\n' "$missing" > "$4"
    echo 'QA first-ever release: prior JS probe skipped because no deployed release exists.'
    ;;
  after)
    [[ $# -eq 3 ]] || fail 'after requires QA origin and state path'
    mapfile -t state < "$3"
    if [[ ${#state[@]} -eq 2 && "${state[0]}" == FIRST_RELEASE ]]; then
      require_missing "${state[1]}"
      echo 'QA first-ever release: no prior JS to retain; missing JS HTTP 404.'
      exit 0
    fi
    [[ ${#state[@]} -eq 3 ]] || fail 'invalid QA probe state'
    [[ "${state[1]}" =~ ^[a-f0-9]{64}$ ]] || fail 'invalid pre-deploy digest'
    [[ "$(js_digest "${state[0]}")" == "${state[1]}" ]] || fail 'retained JS bytes changed'
    require_missing "${state[2]}"
    printf 'QA retained JS HTTP 200, identical SHA-256 %s (%s); missing JS HTTP 404.\n' "${state[1]}" "${state[0]}"
    ;;
  *) fail 'usage: before <QA origin> <previous.json> <candidate.json> <state> | first <QA origin> <candidate.json> <state> | after <QA origin> <state>' ;;
esac
