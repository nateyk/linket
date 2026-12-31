#!/usr/bin/env bash
# Called through the existing QA SSH connection. Output only the prior public
# manifest; exit 42 exclusively for a genuinely first-ever deployment.
set -euo pipefail
fail() { printf 'QA prior manifest: %s\n' "$*" >&2; exit 1; }
root="${1:?deployment root required}"
releases="$root/releases"
current="$root/current"
[[ -d "$releases" && ! -L "$releases" ]] || fail 'release directory unavailable'
[[ "$(readlink -f "$releases")" == "$releases" ]] || fail 'release directory is not canonical'
if [[ ! -L "$current" ]]; then
  [[ ! -e "$current" ]] || fail 'current exists but is not a release symlink'
  shopt -s nullglob
  prior_deployments=("$releases"/*/DEPLOY_META)
  (( ${#prior_deployments[@]} == 0 )) || fail 'current missing despite deployment history'
  exit 42
fi
previous="$(readlink -f "$current")" || fail 'current release symlink cannot resolve'
[[ "$(dirname "$previous")" == "$releases" ]] || fail 'current is outside the release directory'
[[ "$(basename "$previous")" =~ ^[0-9]{8}-[0-9]{6}-[a-f0-9]{7,40}$ ]] || fail 'invalid current release name'
for dir in "$previous" "$previous/public" "$previous/public/build"; do
  [[ -d "$dir" && ! -L "$dir" ]] || fail 'current public build directory is missing or symlinked'
done
manifest="$previous/public/build/manifest.json"
[[ -f "$manifest" && ! -L "$manifest" && -r "$manifest" ]] || fail 'current public Vite manifest is missing or unsafe'
cat -- "$manifest"
