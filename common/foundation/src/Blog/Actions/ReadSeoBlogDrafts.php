<?php

namespace Common\Blog\Actions;

use Illuminate\Support\Facades\Validator;
use InvalidArgumentException;
use JsonException;

class ReadSeoBlogDrafts
{
    public function execute(array $files): array
    {
        $records = [];
        $errors = [];
        foreach ($files as $language => $path) {
            [$translations, $issues] = $this->readLanguage($language, $path);
            array_push($records, ...$translations);
            array_push($errors, ...$issues);
        }

        return [$records, [...$errors, ...$this->checkDuplicates($records), ...$this->checkEnglishSources($records)]];
    }

    private function readLanguage(string $language, string $path): array
    {
        try {
            $rows = $this->readFile($path);
        } catch (InvalidArgumentException) {
            return [[], ["Invalid or empty {$language} JSON file."]];
        }

        $records = [];
        $errors = [];
        foreach ($rows as $index => $row) {
            try {
                $records[] = $this->parseRecord($row, $language);
            } catch (InvalidArgumentException) {
                $errors[] = 'Invalid '.$language.' record '.($index + 1).'.';
            }
        }

        return [$records, $errors];
    }

    private function readFile(string $path): array
    {
        if (!is_file($path)) {
            throw new InvalidArgumentException('Unreadable file.');
        }
        if (!is_readable($path)) {
            throw new InvalidArgumentException('Unreadable file.');
        }

        $rows = $this->decodeFile($path);
        if (!is_array($rows)) {
            throw new InvalidArgumentException('Expected a list.');
        }
        if (!array_is_list($rows)) {
            throw new InvalidArgumentException('Expected a list.');
        }
        if ($rows === []) {
            throw new InvalidArgumentException('Expected a nonempty list.');
        }

        return $rows;
    }

    private function decodeFile(string $path): mixed
    {
        try {
            return json_decode(file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            throw new InvalidArgumentException('Invalid JSON.', previous: $exception);
        }
    }

    private function parseRecord(mixed $row, string $language): array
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

        return ['article' => $row, 'language' => $language, 'key' => $key];
    }

    private function translationKey(string $slug, string $language): string
    {
        if ($language === 'en') {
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
