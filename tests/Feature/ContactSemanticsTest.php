<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use Tests\TestCase;

class ContactSemanticsTest extends TestCase
{
    public function test_contact_has_a_public_heading_and_landmark_before_javascript(): void
    {
        $this->withoutVite();
        foreach (['Mozilla/5.0', 'Googlebot'] as $agent) {
            $response = $this->get('/contact', ['User-Agent' => $agent])->assertOk();
            $document = new \DOMDocument();
            $document->loadHTML('<?xml encoding="UTF-8">'.$response->getContent(), LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET);
            $xpath = new \DOMXPath($document);
            $this->assertSame(1, $xpath->query('//*[@id="root"]//main')->length);
            $this->assertSame(1, $xpath->query('//*[@id="root"]//main//h1')->length);
            $this->assertSame('Contact us', $xpath->evaluate('string(//*[@id="root"]//main//h1)'));
            $this->assertSame(
                app(CanonicalUrl::class)->platform('contact'),
                $xpath->evaluate('string(/html/head/link[@rel="canonical"]/@href)'),
            );
        }
    }
}
