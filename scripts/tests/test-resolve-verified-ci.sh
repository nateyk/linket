#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/bin"
cat > "$tmp/bin/gh" <<'MOCK'
#!/usr/bin/env bash
set -eu
main_sha=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
older_sha=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
case "$2" in
  */branches/main) printf '{"commit":{"sha":"%s"}}\n' "$main_sha";;
  */compare/"$older_sha"..."$main_sha"\?*) printf '{"status":"ahead","merge_base_commit":{"sha":"%s"}}\n' "$older_sha";;
  */compare/*) printf '{"status":"diverged","merge_base_commit":{"sha":"%s"}}\n' "$main_sha";;
  */workflows/ci.yml/runs\?*) printf '{"workflow_runs":[{"id":123,"head_sha":"%s","head_branch":"main","event":"push","status":"completed","conclusion":"success"}]}\n' "$TEST_SHA";;
  */runs/123/artifacts\?*) printf '{"artifacts":[{"id":456,"name":"linket-ci-%s","expired":false,"size_in_bytes":123}]}\n' "$TEST_SHA";;
  */runs/789)
    printf '{"path":"%s","head_branch":"main","event":"workflow_dispatch","status":"completed","conclusion":"%s","run_attempt":2}\n'       "${TEST_WORKFLOW_PATH:-.github/workflows/deploy-production.yml}" "${TEST_QA_CONCLUSION:-success}"
    ;;
  */runs/789/artifacts\?*) printf '{"artifacts":[{"name":"linket-qa-%s-456-2","expired":%s,"size_in_bytes":123}]}\n' "$TEST_SHA" "${TEST_QA_EXPIRED:-false}";;
  *) exit 2;;
esac
MOCK
chmod +x "$tmp/bin/gh"
export PATH="$tmp/bin:$PATH" GITHUB_REF=refs/heads/main GITHUB_REPOSITORY=nateyk/linket GITHUB_OUTPUT="$tmp/out"
sha=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
older_sha=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
diverged_sha=cccccccccccccccccccccccccccccccccccccccc

expect_rejected() {
  if "$@" > /dev/null 2>&1; then
    printf 'Expected rejection: %s\n' "$*" >&2
    exit 1
  fi
}

for candidate in "$sha" "$older_sha"; do
  : > "$GITHUB_OUTPUT"
  TEST_SHA="$candidate" bash scripts/release/resolve-verified-ci.sh "$candidate"
  grep -Fxq "sha=$candidate" "$GITHUB_OUTPUT"
  grep -Fxq 'ci_run_id=123' "$GITHUB_OUTPUT"
  grep -Fxq 'artifact_id=456' "$GITHUB_OUTPUT"
done
export TEST_SHA="$older_sha"
expect_rejected bash scripts/release/resolve-verified-ci.sh "$diverged_sha"
GITHUB_REF=refs/heads/feature expect_rejected bash scripts/release/resolve-verified-ci.sh "$older_sha"
bash scripts/release/verify-qa-deployment.sh "$older_sha" 456 789
expect_rejected bash scripts/release/verify-qa-deployment.sh "$sha" 456 789
expect_rejected bash scripts/release/verify-qa-deployment.sh "$older_sha" 457 789
TEST_QA_CONCLUSION=failure expect_rejected bash scripts/release/verify-qa-deployment.sh "$older_sha" 456 789
TEST_QA_EXPIRED=true expect_rejected bash scripts/release/verify-qa-deployment.sh "$older_sha" 456 789
TEST_WORKFLOW_PATH=.github/workflows/ci.yml expect_rejected bash scripts/release/verify-qa-deployment.sh "$older_sha" 456 789
echo 'PASS: main ancestry and exact QA artifact gates'
