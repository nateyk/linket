<?php

use App\HelpCenter\Models\HcArticle;
use App\HelpCenter\Models\HcCategory;
use Common\Permissions\Models\Permission;
use Common\Roles\Models\Role;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

uses(DatabaseTransactions::class);

beforeEach(function () {
    $guestRole = Role::query()->firstOrCreate(
        ['guests' => true],
        [
            'name' => 'Guests',
            'type' => 'users',
            'internal' => true,
            'default' => false,
        ],
    );

    foreach (['articles.view', 'conversations.create', 'files.create'] as $name) {
        $permission = Permission::query()->firstOrCreate(['name' => $name]);
        $guestRole->permissions()->syncWithoutDetaching([$permission->id]);
    }

    app()->forgetInstance('guestRole');
});

function statefulHcLanding(): TestCase
{
    $csrfToken = 'test-csrf-token';

    /** @var TestCase $test */
    $test = test();

    return $test->withSession(['_token' => $csrfToken])
        ->withHeader('Referer', config('app.url'))
        ->withHeader('X-CSRF-TOKEN', $csrfToken);
}

test('public help center landing api returns categories with section articles', function () {
    $category = HcCategory::query()->create([
        'name' => 'Getting Started',
        'position' => 1,
    ]);
    $section = HcCategory::query()->create([
        'name' => 'Installation',
        'parent_id' => $category->id,
        'position' => 1,
    ]);
    $article = HcArticle::query()->create([
        'title' => 'How to use this documentation?',
        'body' => '<p>Steps</p>',
        'slug' => 'how-to-use-docs-'.Str::random(4),
        'draft' => false,
    ]);
    $article->categories()->attach([
        $section->id => ['position' => 1],
    ]);

    statefulHcLanding()
        ->getJson('/api/v1/hc')
        ->assertOk()
        ->assertJsonPath('loader', 'hcLandingPage')
        ->assertJsonFragment(['title' => 'How to use this documentation?']);
});

test('guest discovery and API list every visible root including root-only articles', function () {
    $privateRole = Role::query()->create([
        'name' => 'Private HC '.Str::random(6),
        'type' => 'users',
        'default' => false,
        'internal' => false,
        'guests' => false,
    ]);

    $publicRoots = collect(range(1, 4))->map(fn ($index) => HcCategory::query()->create([
        'name' => "QA Public root {$index}",
        'position' => -1000 + $index,
    ]));
    $privateRoot = HcCategory::query()->create([
        'name' => 'QA Forbidden root',
        'position' => -2000,
        'visible_to_role' => $privateRole->id,
    ]);

    foreach ($publicRoots as $index => $root) {
        $section = HcCategory::query()->create([
            'name' => "QA Section {$index}",
            'parent_id' => $root->id,
        ]);
        $article = HcArticle::query()->create([
            'title' => "QA Published article {$index}",
            'body' => '<p>Steps</p>',
            'slug' => 'qa-published-'.Str::random(10),
            'draft' => false,
        ]);
        $article->categories()->attach([$root->id, $section->id]);
    }

    $rootOnly = HcArticle::query()->create([
        'title' => 'QA Root-only guide',
        'body' => '<p>Direct category guide</p>',
        'slug' => 'qa-root-only-'.Str::random(10),
        'draft' => false,
    ]);
    $rootOnly->categories()->attach($publicRoots->last()->id);

    foreach ([
        ['title' => 'QA Forbidden placement', 'draft' => false, 'root' => $privateRoot],
        ['title' => 'QA Draft root guide', 'draft' => true, 'root' => $publicRoots->last()],
    ] as $data) {
        $article = HcArticle::query()->create([
            'title' => $data['title'],
            'slug' => Str::slug($data['title']).'-'.Str::random(6),
            'body' => '<p>Not for public discovery</p>',
            'draft' => $data['draft'],
        ]);
        $article->categories()->attach($data['root']->id);
    }

    $this->withoutVite();
    $html = $this->get('/hc')->assertOk();
    $api = statefulHcLanding()->getJson('/api/v1/hc')->assertOk();
    $categories = collect($api->json('categories'));

    foreach ($publicRoots as $index => $root) {
        $html->assertSeeText($root->name)->assertSeeText("QA Published article {$index}");
        $api->assertJsonFragment(['name' => $root->name])
            ->assertJsonFragment(['title' => "QA Published article {$index}"]);
        expect($categories->firstWhere('id', $root->id)['articles'])->toHaveCount($index === 3 ? 1 : 0);
    }

    $html->assertSeeText($rootOnly->title);
    $api->assertJsonFragment(['title' => $rootOnly->title]);
    foreach (['QA Forbidden root', 'QA Forbidden placement', 'QA Draft root guide'] as $hidden) {
        $html->assertDontSeeText($hidden);
        $api->assertDontSee($hidden);
    }

    statefulHcLanding()->getJson('/api/v1/hc/categories/'.$publicRoots->last()->id)
        ->assertOk()->assertJsonFragment(['title' => $rootOnly->title]);
});
