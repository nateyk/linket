<?php

namespace Tests\Feature;

use Common\Core\Prerender\SafeJsonLd;
use Tests\TestCase;

class SafeJsonLdTest extends TestCase
{
    public function test_legacy_renderer_escapes_arrays_and_preencoded_json(): void
    {
        $schema = [
            '@context' => 'https://schema.org',
            '@type' => 'Article',
            'headline' => 'Guide </ScRiPt><script data-injected>alert(1)</script> & "more"',
            'inLanguage' => 'am',
            'description' => 'ሰላም',
            'metadata' => (object) [],
        ];

        foreach ([$schema, json_encode($schema, JSON_UNESCAPED_SLASHES)] as $input) {
            $html = $this->renderLegacy($input);
            $this->assertStringNotContainsString('<script data-injected>', $html);
            $this->assertSame(1, preg_match('#<script class="dst" type="application/ld\+json">(.*?)</script>#s', $html, $matches));
            $this->assertSame($schema['headline'], json_decode($matches[1], true, flags: JSON_THROW_ON_ERROR)['headline']);
            $this->assertJsonStringEqualsJsonString(json_encode($schema), $matches[1]);
            $this->assertStringContainsString('ሰላም', $matches[1]);
        }
    }

    public function test_invalid_or_scalar_payloads_do_not_emit_legacy_scripts(): void
    {
        foreach ([null, false, 42, 'null', 'true', '"string"', '{invalid', '</script><script>alert(1)</script>'] as $input) {
            $this->assertNull(SafeJsonLd::encode($input));
            $this->assertStringNotContainsString('<script', $this->renderLegacy($input));
        }
    }

    public function test_encoder_replaces_invalid_utf8_and_preserves_json_object_shape(): void
    {
        $json = SafeJsonLd::encode(['name' => "Invalid \xFF", 'nested' => (object) []]);
        $this->assertNotNull($json);
        $decoded = json_decode($json, flags: JSON_THROW_ON_ERROR);
        $this->assertSame("Invalid \u{FFFD}", $decoded->name);
        $this->assertInstanceOf(\stdClass::class, $decoded->nested);
        $this->assertSame('{}', SafeJsonLd::encode('{}'));
        $this->assertSame('[]', SafeJsonLd::encode('[]'));
    }

    public function test_unserializable_data_fails_closed(): void
    {
        $this->assertNull(SafeJsonLd::encode(['number' => INF]));
    }

    private function renderLegacy(mixed $input): string
    {
        $meta = new class($input) {
            public function __construct(private mixed $input) {}

            public function getAll(): array
            {
                return [['nodeName' => 'script', '_text' => $this->input]];
            }
        };

        return view()->file(
            base_path('common/foundation/resources/views/prerender/meta-tags.blade.php'),
            ['meta' => $meta],
        )->render();
    }
}
