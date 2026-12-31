<?php

declare(strict_types=1);

// Run under deploy.sh's lock: validate both paths before migrations, then
// prepare the rollback path only immediately before activation. Assets
// are immutable Vite outputs; a hardlink is a regular static file to Apache.
const MAX_RELEASES = 5;
const MAX_ASSETS = 10000;
const MAX_BYTES = 256 * 1024 * 1024;
const LEDGER = '.retained-vite-assets';

function retainedAssetName(mixed $name): string
{
    // Flat Vite-generated, content-hashed public files only. No maps, PHP,
    // arbitrary public paths, nested directories, query strings or traversal.
    if (! is_string($name) || ! preg_match('~\Aassets/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8,}\.(?:js|mjs|css|svg|png|jpe?g|webp|gif|avif|ico|woff2?|ttf|otf|wasm|mp4|webm)\z~D', $name)) {
        throw new RuntimeException('Unexpected Vite asset path; refusing to retain it.');
    }

    return $name;
}

function releaseDirectory(string $root, string $path): string
{
    if (dirname($path) !== $root || ! preg_match('/\A\d{8}-\d{6}-[a-f0-9]{7,40}\z/D', basename($path))
        || is_link($path) || realpath($path) !== $path || ! is_dir($path)) {
        throw new RuntimeException('Release is not a canonical child of the release directory.');
    }

    return $path;
}

function assertRegular(string $path): void
{
    clearstatcache(true, $path);
    if (is_link($path) || ! is_file($path) || ! is_readable($path) || (fileperms($path) & 0022) !== 0) {
        throw new RuntimeException('Vite asset or metadata is not a safe regular file.');
    }
}

function pathPresent(string $path): bool
{
    clearstatcache(true, $path);

    return is_link($path) || file_exists($path);
}

/** @return array<string,string> native manifest name => source path */
function nativeAssets(string $release): array
{
    $build = $release.'/public/build';
    foreach ([$release.'/public', $build, $build.'/assets'] as $directory) {
        if (is_link($directory) || ! is_dir($directory) || realpath($directory) !== $directory
            || (fileperms($directory) & 0022) !== 0) {
            throw new RuntimeException('Vite asset directory is missing or unsafe.');
        }
    }
    assertRegular($build.'/manifest.json');
    $manifest = json_decode(file_get_contents($build.'/manifest.json'), true, 512, JSON_THROW_ON_ERROR);
    if (! is_array($manifest) || $manifest === []) {
        throw new RuntimeException('Vite manifest is empty or invalid.');
    }
    $assets = [];
    foreach ($manifest as $entry) {
        if (! is_array($entry) || ! isset($entry['file'])
            || ! is_array($entry['css'] ?? []) || ! is_array($entry['assets'] ?? [])) {
            throw new RuntimeException('Vite manifest entry is incomplete.');
        }
        foreach ([$entry['file'], ...($entry['css'] ?? []), ...($entry['assets'] ?? [])] as $file) {
            $name = retainedAssetName($file);
            if (! isset($assets[$name])) {
                assertRegular($build.'/'.$name);
                $assets[$name] = $build.'/'.$name;
            }
        }
    }
    if (count($assets) > MAX_ASSETS) {
        throw new RuntimeException('Native Vite output exceeds the retention file limit.');
    }

    return $assets;
}

function sameBytes(string $left, string $right): bool
{
    $a = stat($left);
    $b = stat($right);

    if ($a === false || $b === false) {
        throw new RuntimeException('Unable to inspect Vite asset identity.');
    }
    if ($a['dev'] === $b['dev'] && $a['ino'] === $b['ino']) {
        return true;
    }
    if ($a['size'] !== $b['size']) {
        return false;
    }
    $leftHash = hash_file('sha256', $left);
    $rightHash = hash_file('sha256', $right);

    return $leftHash !== false && $rightHash !== false && $leftHash === $rightHash;
}

/** @return list<string> */
function selectReleases(string $root, string $target, string $previous, int $keep): array
{
    $selected = [$target];
    if ($previous !== '') {
        $selected[] = releaseDirectory($root, $previous);
    }
    // Successful deployments only: a failed or incomplete extracted artifact
    // has no DEPLOY_META. Use IDs, not directory mtime (links/ledgers change it).
    $entries = scandir($root, SCANDIR_SORT_DESCENDING);
    foreach ($entries as $name) {
        if (count($selected) >= $keep) {
            break;
        }
        if (! preg_match('/\A\d{8}-\d{6}-[a-f0-9]{7,40}\z/D', $name)) {
            continue;
        }
        $path = $root.'/'.$name;
        if (in_array($path, $selected, true) || is_link($path) || ! is_dir($path)
            || is_link($path.'/DEPLOY_META') || ! is_file($path.'/DEPLOY_META')) {
            continue;
        }
        $selected[] = releaseDirectory($root, $path);
    }

    return $selected;
}

/** @param array<string,array<string,string>> $native */
function wantedAssets(array $native): array
{
    $wanted = [];
    $bytes = 0;
    foreach ($native as $assets) {
        foreach ($assets as $name => $source) {
            if (isset($wanted[$name])) {
                if (! sameBytes($source, $wanted[$name])) {
                    throw new RuntimeException('Content-hashed Vite paths have conflicting bytes.');
                }
                continue;
            }
            $wanted[$name] = $source;
            $bytes += filesize($source);
            if (count($wanted) > MAX_ASSETS || $bytes > MAX_BYTES) {
                throw new RuntimeException('Combined Vite assets exceed the retention disk/file budget.');
            }
        }
    }

    return $wanted;
}

function readLedger(string $release): array
{
    $path = $release.'/'.LEDGER;
    if (! pathPresent($path)) {
        return [];
    }
    assertRegular($path);
    $names = [];
    if (filesize($path) > 4 * 1024 * 1024) {
        throw new RuntimeException('Vite asset ledger exceeds its size bound.');
    }
    foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $file) {
        $names[retainedAssetName($file)] = true;
    }

    if (count($names) > MAX_ASSETS) {
        throw new RuntimeException('Vite asset ledger exceeds its file count bound.');
    }

    return $names;
}

/** @return array{add: array<string,string>, keep:array<string,bool>, prune:array<string,bool>} */
function planRetention(string $release, array $native, array $wanted): array
{
    $old = readLedger($release);
    $keep = array_fill_keys(array_keys(array_diff_key($wanted, $native)), true);
    $add = [];
    $prune = array_diff_key($old, $keep, $native);
    foreach ($keep as $name => $_) {
        $destination = $release.'/public/build/'.$name;
        if (pathPresent($destination)) {
            assertRegular($destination);
            if (! sameBytes($wanted[$name], $destination)) {
                throw new RuntimeException('Existing destination Vite asset has conflicting bytes.');
            }
            if (! isset($old[$name])) {
                // An existing untracked asset might be a native output not
                // enumerated by the manifest. Never adopt it for deletion.
                unset($keep[$name]);
            }
        } else {
            $add[$name] = $wanted[$name];
        }
    }
    foreach ($prune as $name => $_) {
        $destination = $release.'/public/build/'.$name;
        if (pathPresent($destination)) {
            assertRegular($destination);
        }
    }

    return ['add' => $add, 'keep' => $keep, 'prune' => $prune];
}

function writeLedger(string $release, array $names): void
{
    // Record intents first. A crash after a link but before final reconciliation
    // must not leave untracked copies accumulating in a rollback release.
    $temp = tempnam($release, '.vite-ledger-');
    if ($temp === false) {
        throw new RuntimeException('Unable to create the Vite asset ledger.');
    }
    try {
        if (dirname($temp) !== $release) {
            throw new RuntimeException('Vite asset ledger temp file was not created in its release.');
        }
        $content = $names === [] ? '' : implode("\n", array_keys($names))."\n";
        if (file_put_contents($temp, $content) !== strlen($content) || ! chmod($temp, 0600)) {
            throw new RuntimeException('Unable to safely write the Vite asset ledger.');
        }
        if (! rename($temp, $release.'/'.LEDGER)) {
            throw new RuntimeException('Unable to replace the Vite asset ledger.');
        }
    } finally {
        if (is_file($temp)) {
            unlink($temp);
        }
    }
}

function applyRetention(string $release, array $plan): void
{
    // Prune only tracked, expired aliases before adding new ones. If a
    // previous failed attempt was interrupted, the old ledger still records
    // its files. Retrying cannot grow a rollback release beyond the budget.
    foreach ($plan['prune'] as $name => $_) {
        $destination = $release.'/public/build/'.$name;
        if (pathPresent($destination)) {
            assertRegular($destination);
            if (! unlink($destination)) {
                throw new RuntimeException('Unable to prune an expired retained asset.');
            }
        }
    }
    writeLedger($release, $plan['keep']);
    foreach ($plan['add'] as $name => $source) {
        // link() fails rather than replacing an existing file; no chmod,
        // copying untrusted paths, or symlinking to other release directories.
        if (! link($source, $release.'/public/build/'.$name)) {
            throw new RuntimeException('Unable to retain an immutable asset on the deployment filesystem.');
        }
    }
    printf("Vite asset retention %s: linked %d, pruned %d\n", basename($release), count($plan['add']), count($plan['prune']));
}

try {
    if ($argc < 5 || $argc > 6 || ! ctype_digit($argv[4]) || ! in_array($argv[5] ?? 'both', ['candidate-only', 'both'], true)) {
        throw new RuntimeException('Usage: retain-vite-assets.php <releases> <candidate> <previous-or-empty> <keep-releases> [candidate-only|both]');
    }
    umask(0077);
    [, $root, $candidate, $previous, $keep] = $argv;
    if (is_link($root) || realpath($root) !== $root || ! is_dir($root)
        || (fileperms($root) & 0022) !== 0) {
        throw new RuntimeException('Release root is not canonical or is unsafe.');
    }
    $candidate = releaseDirectory($root, $candidate);
    if ($previous === $candidate) {
        throw new RuntimeException('Candidate and previous releases must be distinct.');
    }

    $limit = min(MAX_RELEASES, max(3, (int) $keep));
    $selected = selectReleases($root, $candidate, $previous, $limit);
    // An immediate rollback must retain the previous successful window even
    // when the new deployment fails health. Allow one extra candidate set on
    // the rollback target, never a recursively accumulated set of imports.
    $rollback = $previous === '' ? [] : selectReleases($root, $previous, $candidate, $limit + 1);
    $native = [];
    foreach (array_unique([...$selected, ...$rollback]) as $release) {
        $native[$release] = nativeAssets($release);
    }
    $wanted = wantedAssets(array_intersect_key($native, array_fill_keys($selected, true)));
    // Validate every source and destination before changing either release.
    $plans = [$candidate => planRetention($candidate, $native[$candidate], $wanted)];
    if ($previous !== '') {
        $rollbackWanted = wantedAssets(array_intersect_key($native, array_fill_keys($rollback, true)));
        $plans[$previous] = planRetention($previous, $native[$previous], $rollbackWanted);
    }
    foreach ($plans as $target => $plan) {
        if (($argv[5] ?? 'both') === 'both' || $target === $candidate) {
            applyRetention($target, $plan);
        }
    }
    printf("Vite retention ready for %d release(s), %d immutable paths, %d bytes.\n",
        count($selected), count($wanted), array_sum(array_map('filesize', $wanted)));
} catch (Throwable $error) {
    fwrite(STDERR, 'VITE RETENTION: '.$error->getMessage()."\n");
    exit(1);
}
