#!/usr/bin/env bash
set -euo pipefail

url="${1:?HTTPS health URL required}"
[[ "$url" == https://* ]] || { echo "HTTPS health URL required" >&2; exit 1; }
# Read-only probe; retry transient TLS/transport failures without relaxing TLS.
status="$(curl --disable --proto '=https' --silent --show-error --fail \
  --retry 5 --retry-all-errors --retry-delay 5 --retry-max-time 90 \
  --connect-timeout 10 --max-time 20 --output /dev/null \
  --write-out '%{http_code}' -- "$url")"
if [[ "$status" != 200 ]]; then
  echo "Public health probe returned HTTP $status (expected 200)" >&2
  exit 1
fi
echo "Public HTTPS health OK (HTTP 200)"
