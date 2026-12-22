<?php

namespace Tests\Unit;

use Common\Blog\Actions\SanitizeBlogHtml;
use DOMDocument;
use PHPUnit\Framework\TestCase;

class SeoBlogDraftContentTest extends TestCase
{
    public function test_amharic_drafts_remain_separate_and_unpublished(): void
    {
        $articles = json_decode(
            file_get_contents(dirname(__DIR__, 2).'/database/seeders/data/seo-blog-drafts-am.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        $this->assertCount(5, $articles);
        $this->assertCount(5, array_unique(array_column($articles, 'slug')));

        foreach ($articles as $article) {
            $this->assertSame('draft', $article['status']);
            $this->assertNull($article['published_at']);
            $this->assertStringEndsWith('-am', $article['slug']);
            $this->assertMatchesRegularExpression('/[\x{1200}-\x{137F}]/u', $article['title']);
            $this->assertLessThanOrEqual(500, mb_strlen($article['meta_description']));
            $this->assertStringContainsString('<a href="https://link.et/', (new SanitizeBlogHtml)->execute($article['body']));
        }
    }

    public function test_editorial_payloads_have_distinct_metadata_and_safe_linked_bodies(): void
    {
        $articles = json_decode(
            file_get_contents(dirname(__DIR__, 2).'/database/seeders/data/seo-blog-drafts.json'),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );
        $this->assertCount(5, $articles);
        foreach (['slug', 'title', 'meta_title', 'meta_description'] as $field) {
            $this->assertCount(5, array_unique(array_column($articles, $field)));
        }

        foreach ($articles as $article) {
            $this->assertSame('draft', $article['status']);
            $this->assertNull($article['published_at']);
            $this->assertMatchesRegularExpression('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $article['slug']);
            $this->assertLessThanOrEqual(500, mb_strlen($article['meta_description']));
            $this->assertLessThanOrEqual(500, mb_strlen($article['excerpt']));
            $this->assertLessThanOrEqual(255, mb_strlen($article['meta_title']));

            $safe = (new SanitizeBlogHtml)->execute($article['body']);
            $document = new DOMDocument;
            $document->loadHTML($safe, LIBXML_NOERROR | LIBXML_NOWARNING);
            $this->assertGreaterThanOrEqual(3, $document->getElementsByTagName('h2')->length);
            $this->assertGreaterThanOrEqual(1, $document->getElementsByTagName('a')->length);
            $this->assertStringNotContainsString('<script', $safe);
            foreach ($document->getElementsByTagName('a') as $link) {
                $this->assertStringStartsWith('https://link.et/', $link->getAttribute('href'));
                $this->assertStringNotContainsString('/blog/', $link->getAttribute('href'));
            }
        }
    }
}
