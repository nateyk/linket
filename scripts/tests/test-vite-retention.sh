#!/usr/bin/env bash
# Integration fixture: real retained file serving across current symlink swaps.
set -euo pipefail
umask 0022
cd "$(dirname "$0")/../.."
helper="$PWD/deploy/retain-vite-assets.php"
tmp="$(mktemp -d)"
server_pid=""
cleanup() {
  if [[ -n "$server_pid" ]]; then kill "$server_pid" 2>/dev/null || true; wait "$server_pid" 2>/dev/null || true; fi
  rm -rf "$tmp"
}
trap cleanup EXIT
releases="$tmp/releases"
mkdir "$releases"
build_release() {
  local dir="$releases/$1" name="$2" body="$3"
  mkdir -p "$dir/public/build/assets"
  printf '%s' "$body" > "$dir/public/build/assets/$name"
  printf '%s' 'shared-bytes' > "$dir/public/build/assets/shared-SHARED00.js"
  printf '%s' 'font' > "$dir/public/build/assets/font-01234567.woff2"
  printf '%s' 'css' > "$dir/public/build/assets/style-01234567.css"
  printf '%s' 'private-looking sourcemap' > "$dir/public/build/assets/$name.map"
  printf '%s' 'untracked public file' > "$dir/public/build/assets/extra-01234567.js"
  printf '{"entry":{"file":"assets/%s","imports":["_shared"],"assets":["assets/font-01234567.woff2"],"css":["assets/style-01234567.css"]},"_shared":{"file":"assets/shared-SHARED00.js"}}\n' "$name" > "$dir/public/build/manifest.json"
  chmod 0644 "$dir"/public/build/assets/* "$dir/public/build/manifest.json"
}
retain() {
  php "$helper" "$releases" "$1" "${2:-}" "${3:-5}" "${4:-both}"
}
swap() {
  ln -s "$1" "$tmp/current.next"
  mv -Tf "$tmp/current.next" "$tmp/current"
}
expect_reject() {
  if retain "$@" >"$tmp/rejection.log" 2>&1; then
    echo "FAIL: unsafe retention inputs were accepted" >&2; exit 1
  fi
  grep -Fq 'VITE RETENTION:' "$tmp/rejection.log"
}

a="$releases/20260101-000000-aaaaaaa"
b="$releases/20260102-000000-bbbbbbb"
build_release "$(basename "$a")" lazy-AAAA0001.js alpha
retain "$a"
swap "$a"
printf 'release_id=%s\n' "$(basename "$a")" > "$a/DEPLOY_META"
build_release "$(basename "$b")" lazy-BBBB0002.js beta
manifest_a="$(sha256sum "$a/public/build/manifest.json")"
manifest_b="$(sha256sum "$b/public/build/manifest.json")"
old_ledger="$(sha256sum "$a/.retained-vite-assets")"
retain "$b" "$a" 5 candidate-only
test "$old_ledger" = "$(sha256sum "$a/.retained-vite-assets")"
test ! -e "$a/public/build/assets/lazy-BBBB0002.js"
test "$a/public/build/assets/lazy-AAAA0001.js" -ef "$b/public/build/assets/lazy-AAAA0001.js"
retain "$b" "$a"
test "$manifest_a" = "$(sha256sum "$a/public/build/manifest.json")"
test "$manifest_b" = "$(sha256sum "$b/public/build/manifest.json")"
test "$a/public/build/assets/lazy-AAAA0001.js" -ef "$b/public/build/assets/lazy-AAAA0001.js"
test "$b/public/build/assets/lazy-BBBB0002.js" -ef "$a/public/build/assets/lazy-BBBB0002.js"
test "$(stat -c %a "$b/public/build/assets/lazy-AAAA0001.js")" = 644
test "$(stat -c %a "$b/.retained-vite-assets")" = 600
test ! -e "$b/public/build/assets/lazy-AAAA0001.js.map"
test ! -e "$a/public/build/assets/lazy-BBBB0002.js.map"
! grep -Fq 'extra-01234567.js' "$b/.retained-vite-assets"

# The public HTTP contract: old lazy assets and current assets are reachable
# at the same /build/assets URLs after a cutover, then on rollback as well.
python3 -u - "$tmp" <<'PY' >"$tmp/http.log" 2>&1 &
import http.server
from functools import partial
import sys
root = sys.argv[1]
handler = partial(http.server.SimpleHTTPRequestHandler, directory=f"{root}/current/public")
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
with open(f"{root}/http-port", "w") as f:
    f.write(str(server.server_address[1]))
server.serve_forever()
PY
server_pid=$!
for _ in {1..50}; do
  [[ -s "$tmp/http-port" ]] && break
  sleep 0.1
done
test -s "$tmp/http-port"
url="http://127.0.0.1:$(cat "$tmp/http-port")/build/assets"
test "$(curl -fsS "$url/lazy-AAAA0001.js")" = alpha
swap "$b"
test "$(curl -fsS "$url/lazy-AAAA0001.js")" = alpha
test "$(curl -fsS "$url/lazy-BBBB0002.js")" = beta
swap "$a"
test "$(curl -fsS "$url/lazy-BBBB0002.js")" = beta
test "$(curl -fsS "$url/lazy-AAAA0001.js")" = alpha
test "$(curl -s -o /dev/null -w '%{http_code}' "$url/missing-XXXXXXXX.js")" = 404
swap "$b"
printf 'release_id=%s\n' "$(basename "$b")" > "$b/DEPLOY_META"

# More successful releases than the cap, plus an incomplete extraction: only
# native manifests of the nominated releases contribute (never nested copies).
previous="$b"
for i in 3 4 5 6 7; do
  release="$releases/2026010$i-000000-cccccc$i"
  build_release "$(basename "$release")" "lazy-CCCC000$i.js" "bytes-$i"
  retain "$release" "$previous"
  swap "$release"
  printf 'release_id=%s\n' "$(basename "$release")" > "$release/DEPLOY_META"
  previous="$release"
done
g="$previous"
test ! -e "$g/public/build/assets/lazy-AAAA0001.js"
test ! -e "$g/public/build/assets/lazy-BBBB0002.js"
test -f "$g/public/build/assets/lazy-CCCC0003.js"
test -f "$g/public/build/assets/lazy-CCCC0007.js"
# An immediate rollback protects the full previously active window plus the incoming version.
test -f "$releases/20260106-000000-cccccc6/public/build/assets/lazy-BBBB0002.js"
swap "$releases/20260106-000000-cccccc6"
test "$(curl -fsS "$url/lazy-BBBB0002.js")" = beta
test "$(curl -fsS "$url/lazy-CCCC0007.js")" = bytes-7
swap "$g"
test -f "$releases/20260106-000000-cccccc6/public/build/assets/lazy-CCCC0007.js"
test "$(curl -s -o /dev/null -w '%{http_code}' "$url/lazy-BBBB0002.js")" = 404

# Simulate manual rollback with the identical helper; then repeat to exercise
# idempotence, no overwritten manifest and no accumulation of prior aliases.
manual="$releases/20260105-000000-cccccc5"
retain "$manual" "$g"
retain "$manual" "$g"
swap "$manual"
test "$(curl -fsS "$url/lazy-CCCC0007.js")" = bytes-7
test "$(curl -fsS "$url/lazy-CCCC0005.js")" = bytes-5
swap "$g"

# An unactivated release is not inherited unless explicitly given as target.
incomplete="$releases/20260108-000000-ddddddd"
build_release "$(basename "$incomplete")" lazy-DDDD0008.js incomplete
next="$releases/20260109-000000-eeeeeee"
build_release "$(basename "$next")" lazy-EEEE0009.js next
retain "$next" "$g"
test ! -e "$next/public/build/assets/lazy-DDDD0008.js"
test ! -e "$g/public/build/assets/lazy-DDDD0008.js"

# The active release must never be touched on a failed prevalidation.
# Same hash, different bytes; conflicting pre-existing destination; symlink
# source and symlinked directory; traversal and malformed/missing manifests.
bad="$releases/20260110-000000-fffffff"
build_release "$(basename "$bad")" shared-SHARED00.js ignored
printf 'different bytes' > "$bad/public/build/assets/shared-SHARED00.js"
before="$(sha256sum "$g/.retained-vite-assets")"
expect_reject "$bad" "$g"
test "$before" = "$(sha256sum "$g/.retained-vite-assets")"
rm -rf "$bad"
build_release "$(basename "$bad")" lazy-FFFF0010.js conflict
printf 'wrong bytes' > "$bad/public/build/assets/lazy-CCCC0007.js"
expect_reject "$bad" "$g"
test "$(cat "$bad/public/build/assets/lazy-CCCC0007.js")" = 'wrong bytes'
test "$before" = "$(sha256sum "$g/.retained-vite-assets")"
rm -rf "$bad"
build_release "$(basename "$bad")" lazy-FFFF0010.js symlink
rm "$bad/public/build/assets/lazy-FFFF0010.js"
printf 'do-not-publish' > "$tmp/private"
ln -s "$tmp/private" "$bad/public/build/assets/lazy-FFFF0010.js"
expect_reject "$bad" "$g"
test ! -e "$g/public/build/assets/lazy-FFFF0010.js"
rm -rf "$bad"
build_release "$(basename "$bad")" lazy-FFFF0010.js symlink-dir
mv "$bad/public/build/assets" "$bad/assets-outside-build"
ln -s "$bad/assets-outside-build" "$bad/public/build/assets"
expect_reject "$bad" "$g"
rm -rf "$bad"
build_release "$(basename "$bad")" lazy-FFFF0010.js traversal
printf '{"entry":{"file":"assets/../../private.js"}}' > "$bad/public/build/manifest.json"
expect_reject "$bad" "$g"
printf '{"entry":{"file":"assets/missing-XXXXXXXX.js"}}' > "$bad/public/build/manifest.json"
expect_reject "$bad" "$g"
printf 'unsafe intermediate handler' > "$bad/public/build/assets/script.php.chunk-FFFF0010.js"
printf '{"entry":{"file":"assets/script.php.chunk-FFFF0010.js"}}' > "$bad/public/build/manifest.json"
expect_reject "$bad" "$g"
test ! -e "$g/public/build/assets/script.php.chunk-FFFF0010.js"
rm -rf "$bad"
build_release "$(basename "$bad")" lazy-FFFF0010.js oversized
truncate -s 268435457 "$bad/public/build/assets/lazy-FFFF0010.js"
expect_reject "$bad" "$g"
expect_reject "$g" "$g"
expect_reject "$g" "$tmp"
test "$before" = "$(sha256sum "$g/.retained-vite-assets")"
test "$(readlink -f "$tmp/current")" = "$g"
# Exercise the actual Apache contract in the separate static release-control
# gate. Built-in fixture server above verifies real static serving and cutover.
echo "PASS: bounded immutable assets, atomic cutover/rollback, pruning, missing HTTP 404 and unsafe-path rejection"
