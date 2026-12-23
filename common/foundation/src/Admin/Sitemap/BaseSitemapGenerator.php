<?php

namespace Common\Admin\Sitemap;

use Carbon\Carbon;
use Common\Core\Contracts\AppUrlGenerator;
use Common\Pages\CustomPage;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class BaseSitemapGenerator
{
    protected int $queryChunkSize = 1000;
    protected string $currentDateTimeString;
    protected int $currentResourceSitemapCount = 0;
    protected string|null $currentXml = null;
    protected int $currentLineCount = 0;

    public function __construct()
    {
        @ini_set('memory_limit', '160M');
        @ini_set('max_execution_time', 7200);
        $this->currentDateTimeString = Carbon::now()->toDateTimeString();
    }

    protected function getAppQueries(): array
    {
        return [];
    }

    protected function getAppStaticUrls(): array
    {
        return [];
    }

    public function generate(): void
    {
        $index = [];

        $queries = array_merge(
            [app(CustomPage::class)
                ->where('type', '!=', CustomPage::FEATURE_TYPE)
                ->select(['id', 'title', 'slug', 'updated_at'])],
            $this->getAppQueries(),
        );

        foreach ($queries as $query) {
            $resourceName = str_replace(
                '_',
                '-',
                $query->getModel()->getTable(),
            );
            $index[$resourceName] = $this->createSitemapForResource(
                $query,
                $resourceName,
            );
        }

        $this->makeStaticMap();
        $this->makeIndex($index);
        $this->afterGeneration($index);
    }

    protected function createSitemapForResource(
        Builder $model,
        string $name,
    ): int {
        $model
            ->orderBy('id')
            ->chunk($this->queryChunkSize, function ($records) use ($name) {
                $modelClass = $records->first()::class;
                $modelName = ucfirst(Str::snake(defined($modelClass.'::MODEL_TYPE') ? constant($modelClass.'::MODEL_TYPE') : class_basename($modelClass)));
                $methodName = "add{$modelName}Line";
                foreach ($records as $record) {
                    if (!$this->isModelEligible($record)) {
                        continue;
                    }


                    // allow extending class to override line adding for specific model
                    foreach ($this->getModelUrls($record) as $url) {
                        $this->writeModelUrl($methodName, $url, $record, $name);
                    }
                }
            });

        if ($this->currentLineCount) {
            $this->save("$name-sitemap-{$this->currentResourceSitemapCount}");
        }

        $numberOfSitemapsGenerated = $this->currentResourceSitemapCount;

        $this->currentResourceSitemapCount = 0;
        $this->currentLineCount = 0;

        return $numberOfSitemapsGenerated;
    }

    private function writeModelUrl(string $method, string $url, Model $model, string $name): void
    {
        if (method_exists($this, $method)) {
            $this->$method($url, $this->getModelUpdatedAt($model), $name);
        } else {
            $this->addNewLine($url, $this->getModelUpdatedAt($model), $name, $this->getSitemapAlternates($model));
        }
    }

    protected function getModelUrls(Model $model): iterable
    {
        yield $this->getModelUrl($model);
    }

    protected function getSitemapAlternates(Model $model): array
    {
        return [];
    }

    protected function addNewLine(string $url, ?string $updatedAt, string $name, array $alternates = [])
    {
        if (!$this->currentXml) {
            $this->startNewXmlFile();
        }

        if ($this->currentLineCount === 50000) {
            $this->save("$name-sitemap-{$this->currentResourceSitemapCount}");
            $this->startNewXmlFile();
        }

        $lastmod = $updatedAt ? "</loc>\n\t\t<lastmod>".$this->formatDate($updatedAt)."</lastmod>" : '</loc>';

        $alternateLinks = '';
        foreach ($alternates as $language => $href) {
            $alternateLinks .= "\n\t\t<xhtml:link rel=\"alternate\" hreflang=\"".htmlspecialchars($language, ENT_XML1 | ENT_QUOTES, 'UTF-8')."\" href=\"".htmlspecialchars($href, ENT_XML1 | ENT_QUOTES, 'UTF-8')."\" />";
        }

        $line =
            "\t" .
            "<url>\n\t\t<loc>" .
            htmlspecialchars($url) .
            $lastmod . $alternateLinks . "\n\t</url>\n";

        $this->currentXml .= $line;

        $this->currentLineCount++;
    }

    protected function save(string $fileName)
    {
        $this->currentXml .= "\n</urlset>";

        File::ensureDirectoryExists(public_path('storage/sitemaps'));
        $this->writeSitemapFile($fileName, $this->currentXml);

        $this->currentXml = null;
        $this->currentLineCount = 0;
        $this->currentResourceSitemapCount++;
    }

    protected function startNewXmlFile()
    {
        $this->currentXml =
            '<?xml version="1.0" encoding="UTF-8"?>' .
            "\n" .
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">' .
            "\n";
    }

    protected function getStaticUrls(): array
    {
        return array_merge(['', 'login', 'register', 'contact'], $this->getAppStaticUrls());
    }

    protected function publicUrl(string $path): string
    {
        return url($path);
    }

    protected function makeStaticMap(): void
    {
        $urls = $this->getStaticUrls();

        $urls = array_map(function ($data) {
            if (is_string($data)) {
                return [
                    'path' => $data,
                    'updated_at' => null,
                ];
            } else {
                return $data;
            }
        }, $urls);

        foreach ($urls as $url) {
            $this->addNewLine(
                $this->publicUrl($url['path']),
                $url['updated_at'] ?? null,
                'static-urls',
            );
        }

        $this->save('static-urls-sitemap');
    }

    protected function makeIndex(array $index): void
    {
        $string =
            '<?xml version="1.0" encoding="UTF-8"?>' .
            "\n" .
            '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' .
            "\n";

        foreach ($index as $resourceName => $resourceSitemapCount) {
            // sitemap count starts from 1
            for ($i = 0; $i <= $resourceSitemapCount - 1; $i++) {
                $url = $this->sitemapFileUrl("{$resourceName}-sitemap-$i");
                $string .=
                    "\t<sitemap>\n" .
                    "\t\t<loc>$url</loc>\n" .
                    "\t</sitemap>\n";
            }
        }

        $staticUrl = $this->sitemapFileUrl('static-urls-sitemap');
        $string .= "\t<sitemap>\n\t\t<loc>{$staticUrl}</loc>\n\t</sitemap>\n";

        $string .= '</sitemapindex>';

        $this->writeSitemapFile('sitemap-index', $string);
    }

    protected function sitemapFileUrl(string $name): string
    {
        return htmlspecialchars($this->publicUrl("storage/sitemaps/$name.xml"), ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }

    protected function writeSitemapFile(string $name, string $xml): void
    {
        $path = public_path("storage/sitemaps/$name.xml");
        if (File::exists($path) && File::get($path) === $xml) {
            return;
        }

        File::replace($path, $xml, 0644);
    }

    protected function afterGeneration(array $index): void {}

    protected function isModelEligible(Model $model): bool
    {
        return true;
    }

    protected function getModelUrl(Model $model): string
    {
        $resourceName = Str::camel(class_basename($model));
        return app(AppUrlGenerator::class)->$resourceName($model);
    }

    protected function formatDate(?string $date = null): string
    {
        if (!$date) {
            $date = $this->currentDateTimeString;
        }
        return date('Y-m-d\TH:i:sP', strtotime($date));
    }

    protected function getModelUpdatedAt(Model $model): ?string
    {
        return !$model->updated_at ||
            $model->updated_at === '0000-00-00 00:00:00'
            ? null
            : (string) $model->updated_at;
    }
}
