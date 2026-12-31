#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
d=.github/workflows/deploy-production.yml
ci=.github/workflows/ci.yml
f=deploy/deploy.sh
grep -Fq 'workflow_dispatch:' "$d"
! grep -Eq '^[[:space:]]*workflow_run:' "$d"
! grep -Fq 'dispatch_build' "$d"
! grep -Fq 'Fallback build when CI artifact missing' "$d"
grep -Fq 'confirm_production:' "$d"
grep -Fq 'resolve-verified-ci.sh' "$d"
grep -Fq "inputs.target == 'production' && 'link-et-production' || 'production'" "$d"
grep -Fq 'verify-qa-deployment.sh' "$d"
grep -Fq 'artifact-ids:' "$d"
grep -Fq 'merge-multiple: true' "$d"
grep -Fq 'https://link.et' "$d"
grep -Fq 'https://linket.agrigebeya.com' "$d"
grep -Fq 'actions/download-artifact@v4' "$d"
grep -Fq 'run-id:' "$d"
grep -Fq 'verify-release-artifact.sh' "$d"
grep -Eq '^ +scp .*deploy/secure-storage.php ' "$d"
grep -Eq '^ +scp .*deploy/release-artifact-secrets.php ' "$d"
grep -Fq -- '--expected-sha=' "$d"
grep -Fq 'verify-release-artifact.sh' "$f"
# PDF invoices need PHP intl; fail deployment before the release symlink switches.
grep -Fq 'for ext in pdo_mysql mbstring openssl fileinfo curl zip bcmath intl; do' "$f"
grep -Fq 'class_exists("NumberFormatter")' "$f"
# Both CI PHP environments explicitly provide the same runtime requirement.
test "$(grep -cF 'extensions: mbstring, pdo_mysql, gd, zip, bcmath, intl,' "$ci")" -eq 2
grep -Fq 'mysqldump is required before production migration' "$f"
grep -Fq 'Backup failure blocks deployment' "$f"
grep -Fq 'gzip -t' "$f"
! grep -Fq 'continuing deploy (manual backup recommended' "$f"
grep -Fq 'test-release-gates.sh' "$ci"
# Cancellation must skip the final join, rather than leaving an obsolete
# queued verification job blocking the next PR run.
grep -Fq 'if: ${{ always() && !cancelled() }}' "$ci"
# All five CI verification jobs must use available GitHub-hosted runners.
# Preserve fail-closed checks: optional external runners may not substitute.
test "$(grep -cE '^[[:space:]]+runs-on: ubuntu-latest[[:space:]]*$' "$ci")" -eq 5
! grep -Eq '^[[:space:]]+runs-on: .*runzumi' "$ci"
# Main pushes get SHA-isolated concurrency; PRs are keyed by PR number.
grep -Fq 'group: ci-v2-${{ github.workflow }}-${{ github.event_name }}-${{ github.event.pull_request.number || github.sha }}' "$ci"
grep -Fq 'test-release-artifact.sh' "$ci"
grep -Fq 'test-resolve-verified-ci.sh' "$ci"
grep -Fq 'bash scripts/release/build-release-artifact.sh' "$ci"
grep -Fq 'bash deploy/verify-release-artifact.sh "${ARTIFACT_NAME}.tar.gz" "$SHA"' "$ci"
! grep -Fq 'tar -czf' "$ci"
grep -Fq '${{ env.ARTIFACT_NAME }}.tar.gz' "$ci"
! grep -Fq '            linket-*.tar.gz' "$ci"
! grep -Fq 'continue-on-error: true' "$ci"
grep -Eq '^ +scp .*deploy/retain-vite-assets.php ' "$d"
grep -Fq 'retain-vite-assets.php' "$f"
grep -Fq 'candidate-only || fail "Vite asset continuity checks failed before migrations"' "$f"
grep -Fq 'both || fail "Vite rollback asset preparation failed before activation"' "$f"
# The gate must run before migrations and the live symlink update.
retention_line="$(grep -nF 'Vite asset continuity checks failed before migrations' "$f" | cut -d: -f1)"
migration_line="$(grep -nF '# ---------- migrate (BEFORE symlink switch)' "$f" | cut -d: -f1)"
test "$retention_line" -lt "$migration_line"
grep -Fq 'RewriteRule ^build/assets(?:/|$) - [R=404,L]' public/.htaccess
grep -Fq 'bash scripts/tests/test-vite-retention-build.sh' "$ci"
grep -A1 -F 'name: Capture currently served QA Vite asset' "$d" | grep -Fq "if: inputs.target == 'qa'"
grep -A1 -F 'name: Verify retained JS through QA public HTTPS' "$d" | grep -Fq "if: inputs.target == 'qa'"
snapshot_line="$(grep -nF 'name: Capture currently served QA Vite asset' "$d" | cut -d: -f1)"
deploy_line="$(grep -nF 'name: Deploy exact approved release' "$d" | cut -d: -f1)"
test "$snapshot_line" -lt "$deploy_line"
probe_line="$(grep -nF 'name: Verify retained JS through QA public HTTPS' "$d" | cut -d: -f1)"
record_line="$(grep -nF 'name: Record successful QA deployment' "$d" | cut -d: -f1)"
test "$probe_line" -lt "$record_line"
grep -Fq 'read-qa-current-vite-manifest.sh' "$d"
grep -Fq 'check-vite-asset-continuity.sh before' "$d"
grep -Fq 'check-vite-asset-continuity.sh first' "$d"
grep -Fq 'check-vite-asset-continuity.sh after' "$d"
bash scripts/tests/test-vite-retention.sh
bash scripts/tests/test-vite-qa-probe.sh
echo "PASS: fail-closed release controls static contract"
