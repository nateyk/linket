<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class MyOrderCourseRoutesTest extends TestCase
{
    public function test_nested_course_pages_are_served_by_the_my_order_portal(): void
    {
        $uris = collect(Route::getRoutes()->getRoutesByMethod()['GET'])
            ->map(fn ($route) => $route->uri());

        $this->assertContains('myportal/courses/{courseId}', $uris);
        $this->assertContains('myportal/courses/{courseId}/lessons/{lessonId}', $uris);
        $this->assertNotContains('dashboard/my-courses', $uris);
        $this->assertNotContains('dashboard/learn/{courseId}', $uris);

        $this->get('/myportal/courses/1')->assertOk();
        $this->get('/myportal/courses/1/lessons/2')->assertOk();
        $this->get('/my-order')->assertRedirect('/myportal');
    }

    public function test_private_client_shells_are_not_indexable_or_cacheable(): void
    {
        foreach ([
            '/myportal', '/myportal/purchases', '/myportal/courses/1/lessons/2',
            '/dashboard', '/admin', '/agent/conversations', '/account-settings/security',
            '/checkout/1/2', '/login', '/register', '/forgot-password',
            '/notifications/settings', '/link-pages/1/preview',
        ] as $path) {
            $response = $this->get($path);
            $response->assertOk();
            $response->assertHeader('X-Robots-Tag', 'noindex, nofollow');
            $response->assertSee('<meta name="robots" content="noindex, nofollow"', false);
            $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        }
    }

    public function test_public_contact_shell_remains_indexable(): void
    {
        $this->get('/contact')->assertOk()->assertHeaderMissing('X-Robots-Tag');
    }

    public function test_unknown_public_urls_return_404_for_every_user_agent(): void
    {
        foreach (['/seo-nonexistent-0f7e94a6', '/seo-nonexistent-0f7e94a6/deeper', '/404'] as $path) {
            foreach (['Mozilla/5.0', 'Googlebot'] as $agent) {
                $this->withHeader('User-Agent', $agent)->get($path)
                    ->assertNotFound()
                    ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
                    ->assertSee('window.bootstrapData', false);
            }
        }
    }

    public function test_known_public_spa_routes_remain_available(): void
    {
        foreach (['/pricing', '/hc', '/help/search/guide'] as $path) {
            $this->get($path)->assertOk();
        }
        $this->get('/pricing')->assertHeaderMissing('X-Robots-Tag');
        $this->get('/hc/tickets')->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $this->get('/help/tickets/new')->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow');
    }

    public function test_misspelled_portal_address_redirects_with_its_query(): void
    {
        $this->get('/my-protal?section=orders')->assertRedirect('/myportal?section=orders');
    }

    public function test_legacy_my_portal_slug_redirects_to_myportal(): void
    {
        $this->get('/my-portal')->assertRedirect('/myportal', 308);
        $this->get('/my-portal?section=orders')->assertRedirect('/myportal?section=orders', 308);
        $this->get('/my-portal/courses/1/lessons/2')->assertRedirect('/myportal/courses/1/lessons/2', 308);
        $this->get('/my-portal/tickets')->assertRedirect('/myportal/tickets', 308);
    }

    public function test_bookmarked_portal_pages_are_served_by_the_application(): void
    {
        foreach (['downloads/sample-order', 'audio/sample-order', 'tickets', 'tickets/new', 'tickets/42'] as $path) {
            $route = Route::getRoutes()->match(\Illuminate\Http\Request::create("/myportal/{$path}"));

            $this->assertSame(\Common\Core\Controllers\HomeController::class.'@render', $route->getActionName());
            $this->get("/myportal/{$path}")->assertOk();
        }
    }
}
