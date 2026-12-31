#!/usr/bin/env bash
# Controlled HTTP response fixture for QA-only release probe; no network.
set -euo pipefail
cd "$(dirname "$0")/../.."
probe="$PWD/scripts/release/check-vite-asset-continuity.sh"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/bin"
cat > "$work/bin/curl" <<'SH'
#!/usr/bin/env bash
set -euo pipefail
[[ "$1" == --disable ]]
protocol=false
while [[ $# -gt 0 ]]; do
  case "$1" in
    --proto) [[ "$2" == '=https' ]]; protocol=true; shift 2 ;;
    --output) output="$2"; shift 2 ;;
    --write-out) format="$2"; shift 2 ;;
    -L|--location) exit 88 ;;
    --) url="$2"; shift 2 ;;
    *) shift ;;
  esac
done
[[ "$protocol" == true ]]
scenario="${CURL_SCENARIO:-normal}"
if [[ "$format" == '%{http_code} %{content_type}' ]]; then
  [[ "$url" =~ \?linket_qa_probe=[a-f0-9]{32}$ ]]
  url="${url%%\?*}"
fi
case "$url" in
  https://linket.agrigebeya.com/build/assets/linket-qa-retention-probe-*.js)
    body='missing'; code=404; mime=text/html
    if [[ "$scenario" == missing_spa ]]; then code=200; fi
    if [[ "$scenario" == missing_redirect ]]; then code=302; fi ;;
  https://linket.agrigebeya.com/build/assets/old-a-11111111.js|https://linket.agrigebeya.com/build/assets/shared-33333333.js)
    body='the old JavaScript bytes'; code=200; mime='text/javascript; charset=UTF-8'
    if [[ "$scenario" == changed ]]; then body='different bytes'; fi
    if [[ "$scenario" == redirect ]]; then code=302; fi
    if [[ "$scenario" == wrong_mime ]]; then mime=text/html; fi
    if [[ "$scenario" == empty ]]; then body=''; fi ;;
  *) exit 89 ;;
esac
printf '%s' "$body" > "$output"
case "$format" in
  '%{http_code} %{content_type}') printf '%s %s' "$code" "$mime" ;;
  '%{http_code}') printf '%s' "$code" ;;
  *) exit 90 ;;
esac
SH
chmod 0700 "$work/bin/curl"
export PATH="$work/bin:$PATH"
origin=https://linket.agrigebeya.com
cat > "$work/old.json" <<'JSON'
{"z":{"file":"assets/old-z-22222222.js"},"b":{"file":"assets/shared-33333333.js"},"a":{"file":"assets/old-a-11111111.js"},"unsafe":{"file":"assets/0.php.asset-44444444.js"}}
JSON
cat > "$work/new.json" <<'JSON'
{"b":{"file":"assets/shared-33333333.js"},"new":{"file":"assets/new-55555555.js"}}
JSON
expect_reject() {
  if bash "$probe" "$@" >"$work/rejection.log" 2>&1; then
    echo "FAIL: unexpected QA asset probe success" >&2
    exit 1
  fi
  grep -Fq 'QA Vite asset probe:' "$work/rejection.log"
}
bash "$probe" before "$origin" "$work/old.json" "$work/new.json" "$work/state"
mapfile -t state < "$work/state"
[[ "${state[0]}" == assets/old-a-11111111.js ]]
[[ "${state[1]}" == "$(printf 'the old JavaScript bytes' | sha256sum | cut -d' ' -f1)" ]]
[[ "${state[2]}" =~ ^assets/linket-qa-retention-probe-[a-f0-9]{32}\.js$ ]]
bash "$probe" after "$origin" "$work/state"
for scenario in changed redirect wrong_mime empty missing_spa missing_redirect; do
  CURL_SCENARIO="$scenario" expect_reject after "$origin" "$work/state"
done
expect_reject before https://link.et "$work/old.json" "$work/new.json" "$work/state"
expect_reject after https://link.et "$work/state"
# A rebuild with no changed filenames must be identified as a common probe.
printf '{"shared":{"file":"assets/shared-33333333.js"}}' > "$work/identical.json"
bash "$probe" before "$origin" "$work/identical.json" "$work/identical.json" "$work/common"
grep -Fxq 'assets/shared-33333333.js' "$work/common"
bash "$probe" after "$origin" "$work/common"
# First-ever release is explicit and still gates on an actual missing-path 404.
bash "$probe" first "$origin" "$work/new.json" "$work/first"
grep -Fxq 'FIRST_RELEASE' "$work/first"
bash "$probe" after "$origin" "$work/first"
CURL_SCENARIO=missing_spa expect_reject after "$origin" "$work/first"

reader="$PWD/scripts/release/read-qa-current-vite-manifest.sh"
root="$work/deploy"
prior="$root/releases/20260101-000000-aaaaaaa"
mkdir -p "$root/releases"
status=0
bash "$reader" "$root" > "$work/read.json" 2>"$work/read.err" || status=$?
[[ "$status" == 42 && ! -s "$work/read.json" ]]
mkdir -p "$prior/public/build"
printf 'release_id=synthetic' > "$prior/DEPLOY_META"
status=0
bash "$reader" "$root" > "$work/read.json" 2>"$work/read.err" || status=$?
[[ "$status" == 1 && ! -s "$work/read.json" ]]
ln -s "$prior" "$root/current"
# Existing current without manifest is a hard failure, not first-ever.
status=0
bash "$reader" "$root" > "$work/read.json" 2>"$work/read.err" || status=$?
[[ "$status" == 1 && ! -s "$work/read.json" ]]
cp "$work/old.json" "$prior/public/build/manifest.json"
bash "$reader" "$root" > "$work/read.json"
cmp "$work/old.json" "$work/read.json"
rm "$prior/public/build/manifest.json"
ln -s "$work/old.json" "$prior/public/build/manifest.json"
status=0
bash "$reader" "$root" > "$work/read.json" 2>"$work/read.err" || status=$?
[[ "$status" == 1 && ! -s "$work/read.json" ]]
echo 'PASS: QA-only immutable asset HTTP digest, 404, MIME, no-redirect, origin and first-release contract'
