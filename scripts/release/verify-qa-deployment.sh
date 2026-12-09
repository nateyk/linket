#!/usr/bin/env bash
set -euo pipefail

fail() { printf 'QA GATE: %s\n' "$*" >&2; exit 1; }
[[ $# -eq 3 ]] || fail 'usage: verify-qa-deployment.sh <sha> <ci-artifact-id> <qa-run-id>'
sha="$1"
artifact_id="$2"
qa_run_id="$3"
repo="${GITHUB_REPOSITORY:-}"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || fail 'invalid source SHA'
[[ "$artifact_id" =~ ^[1-9][0-9]*$ ]] || fail 'invalid CI artifact ID'
[[ "$qa_run_id" =~ ^[1-9][0-9]*$ ]] || fail 'enter the successful QA deployment run ID'
[[ "$repo" =~ ^[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+$ ]] || fail 'invalid repository'

run="$(gh api "repos/$repo/actions/runs/$qa_run_id")" || fail 'cannot load the QA run'
attempt="$(jq -er '
  select(.path == ".github/workflows/deploy-production.yml" and .head_branch == "main"
    and .event == "workflow_dispatch" and .status == "completed" and .conclusion == "success")
  | .run_attempt' <<< "$run")" || fail 'QA run is not a successful deploy from main'
[[ "$attempt" =~ ^[1-9][0-9]*$ ]] || fail 'invalid QA run attempt'

name="linket-qa-$sha-$artifact_id-$attempt"
artifacts="$(gh api "repos/$repo/actions/runs/$qa_run_id/artifacts?per_page=100")" ||
  fail 'cannot load the QA result'
jq -e --arg name "$name" '
  [.artifacts[]? | select(.name == $name and .expired == false and (.size_in_bytes | type == "number" and . > 0))]
  | length == 1' <<< "$artifacts" >/dev/null ||
  fail 'QA did not verify this exact CI artifact'
printf 'QA run %s verified artifact %s for %s\n' "$qa_run_id" "$artifact_id" "$sha"
