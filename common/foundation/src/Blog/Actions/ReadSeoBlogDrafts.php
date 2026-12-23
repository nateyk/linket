<?php

namespace Common\Blog\Actions;

use Common\Blog\SeoBlogLanguage;
use Illuminate\Support\Facades\Validator;
use InvalidArgumentException;
use JsonException;
use SplFileInfo;

class ReadSeoBlogDrafts
{
    public function execute(array $files): array
    {
        $records = [];
        $errors = [];
        foreach ($files as $language => $path) {
            [$translations, $issues] = $this->readLanguage(SeoBlogLanguage::from($language), new SplFileInfo($path));
            array_push($records, ...$translations);
            array_push($errors, ...$issues);
        }

        return [$records, [...$errors, ...$this->checkDuplicates($records), ...$this->checkEnglishSources($records)]];
    }

    private function readLanguage(SeoBlogLanguage $language, SplFileInfo $file): array
    {
        try {
            $rows = $this->readFile($file);
        } catch (InvalidArgumentException) {
            return [[], ["Invalid or empty {$language->value} JSON file."]];
        }

        $records = [];
        $errors = [];
        foreach ($rows as $index => $row) {
            try {
                $records[] = $this->parseRecord($row, $language);
            } catch (InvalidArgumentException) {
                $errors[] = 'Invalid '.$language->value.' record '.($index + 1).'.';
            }
        }

        return [$records, $errors];
    }

    private function readFile(SplFileInfo $file): array
    {
        if ($file->isFile() && $file->isReadable()) {
            return $this->requireList($this->decodeFile($file));
        }

        throw new InvalidArgumentException('Unreadable file.');
    }

    private function requireList(mixed $rows): array
    {
        if (is_array($rows) === false) {
            throw new InvalidArgumentException('Expected a list.');
        }
        if (array_is_list($rows) === false) {
            throw new InvalidArgumentException('Expected a list.');
        }
        if ($rows === []) {
            throw new InvalidArgumentException('Expected a nonempty list.');
        }

        return $rows;
    }

    private function decodeFile(SplFileInfo $file): mixed
    {
        try {
            return json_decode(file_get_contents($file->getPathname()), true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            throw new InvalidArgumentException('Invalid JSON.', previous: $exception);
        }
    }

    private function parseRecord(mixed $row, SeoBlogLanguage $language): array
    {
        $validator = Validator::make(is_array($row) ? $row : [], [
            'title' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:191', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/'],
            'excerpt' => ['required', 'string'],
            'body' => ['required', 'string'],
            'meta_title' => ['required', 'string', 'max:255'],
            'meta_description' => ['required', 'string', 'max:255'],
            'status' => ['required', 'in:draft'],
            'published_at' => ['nullable'],
        ]);
        if ($validator->fails()) {
            throw new InvalidArgumentException('Invalid draft.');
        }
        if (($row['published_at'] ?? null) !== null) {
            throw new InvalidArgumentException('Invalid draft.');
        }

        $key = $this->translationKey($row['slug'], $language);

        return ['article' => $row, 'language' => $language->value, 'key' => $key];
    }

    private function translationKey(string $slug, SeoBlogLanguage $language): string
    {
        if ($language === SeoBlogLanguage::English) {
            return $slug;
        }
        if (!str_ends_with($slug, '-am')) {
            throw new InvalidArgumentException('Expected an Amharic slug ending in -am.');
        }

        return substr($slug, 0, -3);
    }

    private function checkDuplicates(array $records): array
    {
        $slugs = [];
        $errors = [];
        foreach ($records as $record) {
            $slug = $record['article']['slug'];
            if (isset($slugs[$slug])) {
                $errors[] = "Duplicate input slug or translation: {$slug}.";
            }
            $slugs[$slug] = true;
        }

        return $errors;
    }

    private function checkEnglishSources(array $records): array
    {
        $pairs = [];
        foreach ($records as $record) {
            $pairs[$record['key']][$record['language']] = true;
        }

        $errors = [];
        foreach ($pairs as $key => $languages) {
            if (!isset($languages['en'])) {
                $errors[] = "Missing English source for {$key}.";
            }
        }

        return $errors;
    }
}
