<?php

namespace Tests\Feature;

use Tests\TestCase;

class CreatorHomepagePresetTest extends TestCase
{
    public function test_default_creator_homepage_is_valid_and_editable(): void
    {
        $config = json_decode(file_get_contents(resource_path('defaults/creator-homepage.json')), true);
        $this->assertIsArray($config['sections'] ?? null);
        $this->assertSame('Your storefront, built to sell', $config['sections'][0]['title']);
        $this->assertSame('creator', $config['sections'][0]['presentation']);
        $this->assertTrue($config['sections'][0]['showStorefrontPreview']);
        $this->assertTrue($config['sections'][0]['showcaseLayout']);
        $this->assertTrue($config['sections'][2]['centeredLayout']);
        $this->assertSame('images/landing/creator-hero.svg', $config['sections'][0]['image']['src']);
        $this->assertSame('images/landing/creator-storefront.svg', $config['sections'][0]['supportingImages'][0]['src']);
        $this->assertSame('images/landing/creator-checkout.svg', $config['sections'][0]['supportingImages'][1]['src']);
        $this->assertSame('catalog', $config['sections'][3]['presentation']);
        $this->assertSame('What you can sell and offer', $config['sections'][3]['title']);
        $this->assertCount(4, $config['sections'][3]['features']);
        foreach ($config['sections'][3]['features'] as $feature) {
            $this->assertFileExists(public_path($feature['image']['src']));
        }
        $this->assertContains('pricing', array_column($config['sections'], 'name'));
        $this->assertContains('faq', array_column($config['sections'], 'name'));
        $this->assertSame('/register', $config['sections'][0]['buttons'][0]['action']);
        $this->assertSame('creator-stories', $config['sections'][6]['name']);
        $this->assertSame([], $config['sections'][6]['stories']);
        $this->assertStringNotContainsString('500', $config['sections'][7]['title']);
    }

    public function test_default_settings_and_preset_share_the_same_sections(): void
    {
        $defaults = collect(require resource_path('defaults/default-settings.php'));
        $landing = json_decode($defaults->firstWhere('name', 'landingPage')['value'], true);
        $preset = json_decode(file_get_contents(resource_path('defaults/creator-homepage.json')), true);
        $this->assertSame($preset, $landing);
    }
}
