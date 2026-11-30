<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use App\Folders\Models\Folder;
use App\Links\Models\Link;
use App\Models\User;
use Common\Core\Rendering\CrawlerDetector;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class LinkFolderPublicSeoTest extends TestCase
{
    use DatabaseTransactions;

    public function test_link_and_folder_metadata_uses_shared_escaped_head_and_stable_canonical(): void
    {
        foreach (['link-page', 'folder-page'] as $page) {
            $data = [
                'name' => 'A "quoted" <title>',
                'description' => 'A & B',
                'back_half' => 'public-collection',
                'domain_id' => 42,
                'domain' => ['host' => 'https://creator.example.test'],
                'image' => 'https://creator.example.test/cover.png',
            ];
            $html = view("seo.$page.seo-tags", ['data' => $data])->render();
            $xpath = $this->parseSeoHead('<html><head>'.$html.'</head></html>');
            $canonical = 'https://creator.example.test/public-collection';

            $this->assertSame(1, $xpath->query('/html/head/title')->length);
            $this->assertSame($data['name'], $xpath->evaluate('string(/html/head/title)'));
            $this->assertSame($canonical, $xpath->evaluate('string(/html/head/link[@rel="canonical"]/@href)'));
            $this->assertSame($canonical, $xpath->evaluate('string(/html/head/meta[@property="og:url"]/@content)'));
            $this->assertSame($data['description'], $xpath->evaluate('string(/html/head/meta[@name="description"]/@content)'));
            $this->assertSame('summary_large_image', $xpath->evaluate('string(/html/head/meta[@name="twitter:card"]/@content)'));
            $this->assertSame($data['image'], $xpath->evaluate('string(/html/head/meta[@property="og:image"]/@content)'));
        }
    }

    public function test_missing_optional_metadata_uses_a_description_and_summary_card(): void
    {
        foreach (['link-page', 'folder-page'] as $page) {
            $data = ['name' => 'Public collection', 'back_half' => 'collection'];
            $xpath = $this->parseSeoHead('<html><head>'.view("seo.$page.seo-tags", ['data' => $data])->render().'</head></html>');
            $this->assertSame(app(CanonicalUrl::class)->storefront($data), $xpath->evaluate('string(/html/head/link[@rel="canonical"]/@href)'));
            $this->assertSame('Public collection - '.settings('branding.site_name'), $xpath->evaluate('string(/html/head/meta[@name="description"]/@content)'));
            $this->assertSame('summary', $xpath->evaluate('string(/html/head/meta[@name="twitter:card"]/@content)'));
        }
    }

    public function test_public_folder_crawler_receives_metadata_without_loading_private_child_links(): void
    {
        $creator = $this->creator();
        $folder = Folder::query()->create([
            'name' => 'Public resources',
            'description' => 'Resource collection',
            'back_half' => Str::random(8),
            'user_id' => $creator->id,
            'workspace_id' => 0,
            'rotator' => false,
        ]);
        Link::query()->create([
            'name' => 'Private child marker',
            'back_half' => Str::random(8),
            'user_id' => $creator->id,
            'workspace_id' => 0,
            'folder_id' => $folder->id,
            'long_url' => 'https://example.test/private-child',
            'type' => 'frame',
            'password' => 'secret',
        ]);
        $this->assertSame('folder-page', $folder->getFrontendRenderData()['pageName']);
        $this->assertSame($folder->id, $folder->getFrontendRenderData()['data']->resolve()['id']);

        $response = $this->crawler('/'.$folder->back_half.'?utm_source=test')->assertOk();
        $response->assertHeaderMissing('X-Robots-Tag');
        $response->assertSee('<h1>Public resources</h1>', false);
        $response->assertDontSee('Private child marker');
        $xpath = $this->parseSeoHead($response->getContent());
        $this->assertSame(app(CanonicalUrl::class)->storefront(['back_half' => $folder->back_half]), $xpath->evaluate('string(/html/head/link[@rel="canonical"]/@href)'));
    }

    public function test_rendered_link_metadata_and_direct_redirect_keep_existing_contracts(): void
    {
        $creator = $this->creator();
        $link = Link::query()->create([
            'name' => 'Public resource',
            'description' => 'A useful resource',
            'back_half' => Str::random(8),
            'user_id' => $creator->id,
            'workspace_id' => 0,
            'long_url' => 'https://example.test/resource',
            'type' => 'frame',
        ]);

        $response = $this->crawler('/'.$link->back_half.'?utm_source=test')->assertOk();
        $xpath = $this->parseSeoHead($response->getContent());
        $this->assertSame('Public resource', $xpath->evaluate('string(/html/head/title)'));
        $this->assertSame(app(CanonicalUrl::class)->storefront(['back_half' => $link->back_half]), $xpath->evaluate('string(/html/head/link[@rel="canonical"]/@href)'));

        $this->crawler('/'.$link->back_half.'?preview=1')
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertDontSee('<h1>Public resource</h1>', false);

        $link->update(['type' => 'direct']);
        $this->crawler('/'.$link->back_half)->assertStatus(301)->assertRedirect('https://example.test/resource');
    }

    public function test_rendered_rotator_is_not_indexable(): void
    {
        $creator = $this->creator();
        $folder = Folder::query()->create([
            'name' => 'Rotating resources',
            'back_half' => Str::random(8),
            'user_id' => $creator->id,
            'workspace_id' => 0,
            'rotator' => true,
        ]);
        $link = Link::query()->create([
            'name' => 'Rotating destination',
            'back_half' => Str::random(8),
            'user_id' => $creator->id,
            'workspace_id' => 0,
            'folder_id' => $folder->id,
            'long_url' => 'https://example.test/rotating',
            'type' => 'frame',
        ]);

        $data = $folder->getFrontendRenderData();
        $this->assertSame('link-page', $data['pageName']);
        $this->assertSame($link->id, $data['data']->resolve()['id']);

        $this->crawler('/'.$folder->back_half)
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow');
    }

    private function creator(): User
    {
        $token = Str::lower(Str::random(12));
        $creator = User::query()->forceCreate([
            'name' => 'Creator '.$token,
            'username' => $token,
            'email' => $token.'@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        (new CreateWorkspace())->createPersonalWorkspace($creator);
        ActiveWorkspace::clearCache();

        return $creator;
    }

    private function crawler(string $path)
    {
        $agent = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
        $previous = $_SERVER['HTTP_USER_AGENT'] ?? null;
        $_SERVER['HTTP_USER_AGENT'] = $agent;
        $this->app->instance(CrawlerDetector::class, new CrawlerDetector());

        try {
            return $this->withHeader('User-Agent', $agent)->get($path);
        } finally {
            if ($previous === null) {
                unset($_SERVER['HTTP_USER_AGENT']);
            } else {
                $_SERVER['HTTP_USER_AGENT'] = $previous;
            }
        }
    }

    private function parseSeoHead(string $html): \DOMXPath
    {
        $document = new \DOMDocument();
        $this->assertTrue($document->loadHTML($html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET));

        return new \DOMXPath($document);
    }

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }
}
