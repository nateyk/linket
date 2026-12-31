<?php

declare(strict_types=1);

// Run under deploy.sh's lock: validate both paths before migrations, and
// prepare the rollback target only immediately before activation.
const MAX_RELEASES = 5;
const MAX_ASSETS = 10000;
const MAX_BYTES = 256 * 1024 * 1024;

/** Canonical on-disk path; never follow an unexpected symlink. */
final class ViteLocalPath
{
    public function __construct(public readonly string $value) {}

    public function child(string $component): self
    {
        return new self($this->value.'/'.$component);
    }

    public function exists(): bool
    {
        clearstatcache(true, $this->value);

        return is_link($this->value) || file_exists($this->value);
    }

    public function isRegularFile(): bool
    {
        return ! is_link($this->value) && is_file($this->value);
    }

    public function isDirectory(): bool
    {
        return ! is_link($this->value) && is_dir($this->value);
    }

    public function assertDirectory(): void
    {
        if (! $this->isDirectory() || realpath($this->value) !== $this->value) {
            throw new RuntimeException('Vite directory is missing, noncanonical or unsafe.');
        }
        $this->assertSafeMode();
    }

    public function assertRegular(): void
    {
        clearstatcache(true, $this->value);
        if (! $this->isRegularFile() || ! is_readable($this->value)) {
            throw new RuntimeException('Vite asset or metadata must be a readable regular file.');
        }
        $this->assertSafeMode();
    }

    private function assertSafeMode(): void
    {
        if ((fileperms($this->value) & 0022) !== 0) {
            throw new RuntimeException('Vite asset or metadata must prohibit group and other writes.');
        }
    }

    public function size(): int
    {
        return filesize($this->value);
    }

    private function digest(): string
    {
        $hash = hash_file('sha256', $this->value);
        if ($hash === false) {
            throw new RuntimeException('Unable to digest Vite asset.');
        }

        return $hash;
    }

    private function identity(): array
    {
        $stat = stat($this->value);
        if ($stat === false) {
            throw new RuntimeException('Unable to inspect Vite asset.');
        }

        return [$stat['dev'], $stat['ino']];
    }

    public function matches(self $other): bool
    {
        if ($this->identity() === $other->identity()) {
            return true;
        }

        return $this->size() === $other->size() && $this->digest() === $other->digest();
    }
}

/** Flat, content-hashed Vite output only; excludes source maps and PHP. */
final class ViteAssetName
{
    public function __construct(public readonly string $value)
    {
        if (! preg_match('~\Aassets/[A-Za-z0-9_-][A-Za-z0-9_.-]*-[A-Za-z0-9_-]{8,}\.(?:js|mjs|css|svg|png|jpe?g|webp|gif|avif|ico|woff2?|ttf|otf|wasm|mp4|webm)\z~D', $value)) {
            throw new RuntimeException('Unexpected Vite asset path; refusing to retain it.');
        }
        // Apache mod_mime can match an intermediate extension, not just the
        // final .js/.css suffix. Never carry a handler-shaped filename.
        if (preg_match('~\.(?:php[0-9]?|phtml|phar|cgi|fcgi|pl|py|sh|shtml)(?:\.|$)~i', $value)) {
            throw new RuntimeException('Executable extension is not a static Vite asset.');
        }
    }
}

final class ViteRelease
{
    private ?ViteAssetSet $native = null;

    public function __construct(public readonly ViteLocalPath $path, ViteLocalPath $root)
    {
        if (dirname($path->value) !== $root->value || ! self::validName(basename($path->value))) {
            throw new RuntimeException('Release must be a direct, named child of the release root.');
        }
        $path->assertDirectory();
    }

    public static function validName(string $name): bool
    {
        return (bool) preg_match('/\A\d{8}-\d{6}-[a-f0-9]{7,40}\z/D', $name);
    }

    public function publicBuild(): ViteLocalPath
    {
        $public = $this->path->child('public');
        $build = $public->child('build');
        foreach ([$public, $build, $build->child('assets')] as $directory) {
            $directory->assertDirectory();
        }

        return $build;
    }

    public function native(): ViteAssetSet
    {
        return $this->native ??= (new ViteManifest($this->publicBuild()))->assets();
    }

    public function asset(ViteAssetName $name): ViteLocalPath
    {
        return $this->path->child('public/build')->child($name->value);
    }
}

final class ViteAsset
{
    public function __construct(public readonly ViteAssetName $name, public readonly ViteLocalPath $file)
    {
        $file->assertRegular();
    }

    public function assertMatches(ViteLocalPath $other): void
    {
        $other->assertRegular();
        if (! $this->file->matches($other)) {
            throw new RuntimeException('Content-hashed Vite paths have conflicting bytes.');
        }
    }
}

/** Native asset paths and aggregate size; union is strictly bounded. */
final class ViteAssetSet
{
    public array $entries = [];

    public int $bytes = 0;

    public function add(ViteAsset $asset): void
    {
        $key = $asset->name->value;
        if (isset($this->entries[$key])) {
            $this->entries[$key]->assertMatches($asset->file);

            return;
        }
        $this->entries[$key] = $asset;
        $this->bytes += $asset->file->size();
        $this->assertBudget();
    }

    private function assertBudget(): void
    {
        if (count($this->entries) > MAX_ASSETS || $this->bytes > MAX_BYTES) {
            throw new RuntimeException('Combined Vite assets exceed the retention disk/file budget.');
        }
    }

    public function merge(self $incoming): void
    {
        foreach ($incoming->entries as $asset) {
            $this->add($asset);
        }
    }

    public function contains(ViteAssetName $name): bool
    {
        return isset($this->entries[$name->value]);
    }
}

final class ViteManifest
{
    public function __construct(private readonly ViteLocalPath $build) {}

    private function read(): array
    {
        $path = $this->build->child('manifest.json');
        $path->assertRegular();
        $manifest = json_decode(file_get_contents($path->value), true, 512, JSON_THROW_ON_ERROR);
        if (! is_array($manifest) || $manifest === []) {
            throw new RuntimeException('Vite manifest is empty or invalid.');
        }

        return $manifest;
    }

    private function assetNames(mixed $entry): array
    {
        if (! is_array($entry) || ! isset($entry['file'])) {
            throw new RuntimeException('Vite manifest entry must include a file.');
        }
        $css = $entry['css'] ?? [];
        $media = $entry['assets'] ?? [];
        if (! is_array($css) || ! is_array($media)) {
            throw new RuntimeException('Vite manifest asset lists must be arrays.');
        }

        return [$entry['file'], ...$css, ...$media];
    }

    private function collect(ViteAssetSet $set, ViteAssetName $name): void
    {
        if (! $set->contains($name)) {
            $set->add(new ViteAsset($name, $this->build->child($name->value)));
        }
    }

    public function assets(): ViteAssetSet
    {
        $set = new ViteAssetSet;
        foreach ($this->read() as $entry) {
            foreach ($this->assetNames($entry) as $file) {
                $this->collect($set, new ViteAssetName($file));
            }
        }

        return $set;
    }
}

final class ViteReleaseSet
{
    private array $releases = [];

    public function add(ViteRelease $release): void
    {
        $this->releases[$release->path->value] = $release;
    }

    public function contains(ViteLocalPath $path): bool
    {
        return isset($this->releases[$path->value]);
    }

    public function count(): int
    {
        return count($this->releases);
    }

    public function assets(): ViteAssetSet
    {
        $union = new ViteAssetSet;
        foreach ($this->releases as $release) {
            $union->merge($release->native());
        }

        return $union;
    }
}

final class ViteReleaseHistory
{
    public function __construct(private readonly ViteLocalPath $root) {}

    private function eligible(ViteLocalPath $path, ViteReleaseSet $selected): bool
    {
        if ($selected->contains($path) || ! $path->isDirectory()) {
            return false;
        }
        if (! ViteRelease::validName(basename($path->value))) {
            return false;
        }

        // Failed or incomplete extractions have no DEPLOY_META.
        return $path->child('DEPLOY_META')->isRegularFile();
    }

    private function historical(ViteReleaseSet $selected): Generator
    {
        // IDs, not directory mtime (links/ledgers may change it).
        foreach (scandir($this->root->value, SCANDIR_SORT_DESCENDING) as $name) {
            $path = $this->root->child($name);
            if ($this->eligible($path, $selected)) {
                yield new ViteRelease($path, $this->root);
            }
        }
    }

    public function select(ViteRelease $target, ?ViteRelease $other, int $limit): ViteReleaseSet
    {
        $selected = new ViteReleaseSet;
        $selected->add($target);
        if ($other !== null) {
            $selected->add($other);
        }
        foreach ($this->historical($selected) as $release) {
            $selected->add($release);
            if ($selected->count() >= $limit) {
                break;
            }
        }

        return $selected;
    }
}

/** The private ledger records only managed imported files, not native assets. */
final class ViteAssetLedger
{
    public function __construct(private readonly ViteRelease $release) {}

    private function path(): ViteLocalPath
    {
        return $this->release->path->child('.retained-vite-assets');
    }

    public function read(): array
    {
        $path = $this->path();
        if (! $path->exists()) {
            return [];
        }
        $path->assertRegular();
        if ($path->size() > 4 * 1024 * 1024) {
            throw new RuntimeException('Vite asset ledger exceeds its size bound.');
        }
        $names = [];
        foreach (file($path->value, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $file) {
            $names[$file] = new ViteAssetName($file);
        }
        if (count($names) > MAX_ASSETS) {
            throw new RuntimeException('Vite asset ledger exceeds its file count bound.');
        }

        return $names;
    }

    private function temporaryPath(): ViteLocalPath
    {
        $path = tempnam($this->release->path->value, '.vite-ledger-');
        if ($path === false) {
            throw new RuntimeException('Unable to create the Vite asset ledger.');
        }
        if (dirname($path) !== $this->release->path->value) {
            unlink($path);
            throw new RuntimeException('Vite asset ledger temp file is outside its release.');
        }

        return new ViteLocalPath($path);
    }

    private function replace(ViteLocalPath $temporary, string $content): void
    {
        if (file_put_contents($temporary->value, $content) !== strlen($content)) {
            throw new RuntimeException('Unable to write Vite asset ledger.');
        }
        if (! chmod($temporary->value, 0600)) {
            throw new RuntimeException('Unable to secure Vite asset ledger.');
        }
        if (! rename($temporary->value, $this->path()->value)) {
            throw new RuntimeException('Unable to replace Vite asset ledger.');
        }
    }

    public function write(array $names): void
    {
        $temporary = $this->temporaryPath();
        $content = $names === [] ? '' : implode("\n", array_keys($names))."\n";
        try {
            $this->replace($temporary, $content);
        } finally {
            if ($temporary->exists()) {
                unlink($temporary->value);
            }
        }
    }
}

final class ViteRetentionPlan
{
    private ViteAssetLedger $ledger;

    private array $old;

    private array $keep = [];

    private array $add = [];

    private array $prune;

    public function __construct(private readonly ViteRelease $release, ViteAssetSet $wanted)
    {
        $this->ledger = new ViteAssetLedger($release);
        $this->old = $this->ledger->read();
        foreach ($wanted->entries as $asset) {
            $this->consider($asset);
        }
        $this->prune = array_diff_key($this->old, $this->keep, $release->native()->entries);
        foreach ($this->prune as $name) {
            $this->validateExpired($name);
        }
    }

    private function consider(ViteAsset $asset): void
    {
        if ($this->release->native()->contains($asset->name)) {
            return;
        }
        $key = $asset->name->value;
        $destination = $this->release->asset($asset->name);
        if (! $destination->exists()) {
            $this->add[$key] = $asset;
            $this->keep[$key] = $asset->name;

            return;
        }
        $asset->assertMatches($destination);
        // Existing untracked native output is never adopted for deletion.
        if (isset($this->old[$key])) {
            $this->keep[$key] = $asset->name;
        }
    }

    private function validateExpired(ViteAssetName $name): void
    {
        $file = $this->release->asset($name);
        if ($file->exists()) {
            $file->assertRegular();
        }
    }

    private function pruneExpired(ViteAssetName $name): void
    {
        $file = $this->release->asset($name);
        if (! $file->exists()) {
            return;
        }
        $file->assertRegular();
        if (! unlink($file->value)) {
            throw new RuntimeException('Unable to prune an expired retained asset.');
        }
    }

    private function linkAsset(ViteAsset $asset): void
    {
        $target = $this->release->asset($asset->name);
        // Regular hardlinks preserve permissions and never overwrite. The
        // content remains accessible even after the source release is removed.
        if (! link($asset->file->value, $target->value)) {
            throw new RuntimeException('Unable to retain immutable Vite asset on the deployment filesystem.');
        }
    }

    public function apply(): void
    {
        // Prune tracked expired aliases first; a crash leaves the old ledger
        // intact. Record new intents before creating links to bound retries.
        foreach ($this->prune as $name) {
            $this->pruneExpired($name);
        }
        $this->ledger->write($this->keep);
        foreach ($this->add as $asset) {
            $this->linkAsset($asset);
        }
        printf("Vite asset retention %s: linked %d, pruned %d\n",
            basename($this->release->path->value), count($this->add), count($this->prune));
    }
}

try {
    if ($argc < 5 || $argc > 6 || ! ctype_digit($argv[4]) || ! in_array($argv[5] ?? 'both', ['candidate-only', 'both'], true)) {
        throw new RuntimeException('Usage: retain-vite-assets.php <releases> <candidate> <previous-or-empty> <keep-releases> [candidate-only|both]');
    }
    umask(0077);
    $root = new ViteLocalPath($argv[1]);
    $root->assertDirectory();
    $candidate = new ViteRelease(new ViteLocalPath($argv[2]), $root);
    $previous = $argv[3] === '' ? null : new ViteRelease(new ViteLocalPath($argv[3]), $root);
    if ($previous?->path->value === $candidate->path->value) {
        throw new RuntimeException('Candidate and previous releases must be distinct.');
    }
    $limit = min(MAX_RELEASES, max(3, (int) $argv[4]));
    $history = new ViteReleaseHistory($root);
    $activeSet = $history->select($candidate, $previous, $limit);
    $wanted = $activeSet->assets();
    $candidatePlan = new ViteRetentionPlan($candidate, $wanted);

    // Retain the previous successful window plus the incoming candidate on
    // the rollback target. The same disk/path bounds apply, with no recursive
    // imports and no previous-active mutation until the final activation gate.
    $rollbackPlan = $previous === null ? null
        : new ViteRetentionPlan($previous, $history->select($previous, $candidate, $limit + 1)->assets());
    $candidatePlan->apply();
    if (($argv[5] ?? 'both') === 'both') {
        $rollbackPlan?->apply();
    }
    printf("Vite retention ready for %d release(s), %d immutable paths, %d bytes.\n",
        $activeSet->count(), count($wanted->entries), $wanted->bytes);
} catch (Throwable $error) {
    fwrite(STDERR, 'VITE RETENTION: '.$error->getMessage()."\n");
    exit(1);
}
