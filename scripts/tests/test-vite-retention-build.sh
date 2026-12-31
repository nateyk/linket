#!/usr/bin/env bash
# Exercise the same PHP deployment helper against the actual freshly built Vite
# manifest and every production asset it references (no synthetic estimates).
set -euo pipefail
umask 0022
cd "$(dirname "$0")/../.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
releases="$tmp/releases"
previous="$releases/20260101-000000-aaaaaaa"
candidate="$releases/20260102-000000-bbbbbbb"
mkdir -p "$previous/public" "$candidate/public/build/assets"
cp -a public/build "$previous/public/build"
printf 'release_id=%s\n' "$(basename "$previous")" > "$previous/DEPLOY_META"
printf 'retention-fixture' > "$candidate/public/build/assets/retention-fixture-01234567.js"
printf '{"fixture":{"file":"assets/retention-fixture-01234567.js"}}\n' > "$candidate/public/build/manifest.json"
previous_sha="$(sha256sum "$previous/public/build/manifest.json")"
candidate_sha="$(sha256sum "$candidate/public/build/manifest.json")"
php deploy/retain-vite-assets.php "$releases" "$candidate" "$previous" 5 candidate-only
test "$previous_sha" = "$(sha256sum "$previous/public/build/manifest.json")"
test "$candidate_sha" = "$(sha256sum "$candidate/public/build/manifest.json")"
test ! -e "$previous/public/build/assets/retention-fixture-01234567.js"
test -s "$candidate/.retained-vite-assets"
# Every retained path is a regular hardlink from the real build, preserving
# exact file identity and permissions; no maps can appear in the ledger.
while IFS= read -r relative; do
  test "$candidate/public/build/$relative" -ef "$previous/public/build/$relative"
  test ! -L "$candidate/public/build/$relative"
  test "$(stat -c %a "$candidate/public/build/$relative")" = "$(stat -c %a "$previous/public/build/$relative")"
done < "$candidate/.retained-vite-assets"
! grep -Eq '\.map$' "$candidate/.retained-vite-assets"
printf 'PASS: actual Vite manifest retained %s paths, %s bytes (no source maps)\n' \
  "$(wc -l < "$candidate/.retained-vite-assets")" \
  "$(find "$candidate/public/build/assets" -type f ! -name retention-fixture-01234567.js -printf '%s\n' | awk '{sum+=$1} END{print sum}')"
