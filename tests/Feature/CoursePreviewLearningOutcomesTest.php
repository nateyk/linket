<?php

namespace Tests\Feature;

use App\Courses\Models\Chapter;
use App\Courses\Models\Course;
use App\Courses\Models\Lesson;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Actions\CreateWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class CoursePreviewLearningOutcomesTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    private function stateful(): static
    {
        $csrfToken = 'test-csrf-token';

        return $this->withSession(['_token' => $csrfToken])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $csrfToken);
    }

    #[Test]
    public function course_preview_returns_learning_outcomes()
    {
        $creator = User::factory()->create();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        ActiveWorkspace::clearCache();

        $outcomes = ['Build your first course', 'Publish and sell it'];

        $product = DigitalProduct::create([
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
            'title' => 'Course With Outcomes',
            'description' => 'A course description',
            'learning_outcomes' => $outcomes,
            'price_cents' => 0,
            'currency' => 'ETB',
            'status' => 'draft',
            'type' => 'course',
        ]);

        $course = Course::create([
            'digital_product_id' => $product->id,
            'instructor_user_id' => $creator->id,
        ]);

        $chapter = Chapter::create([
            'course_id' => $course->id,
            'title' => 'Chapter 1',
            'sort_order' => 0,
        ]);

        Lesson::create([
            'course_id' => $course->id,
            'chapter_id' => $chapter->id,
            'title' => 'Public lesson outline',
            'content' => 'private lesson body',
            'video_url' => 'https://private.example.test/video',
            'status' => 'published',
            'sort_order' => 0,
        ]);
        Lesson::create([
            'course_id' => $course->id,
            'chapter_id' => $chapter->id,
            'title' => 'Draft lesson not public',
            'status' => 'draft',
            'sort_order' => 1,
        ]);

        $path = "/dashboard/items/{$product->id}/course/preview";
        $this->get($path)->assertRedirect('/login');

        $response = $this->stateful()
            ->actingAs($creator)
            ->getJson("/api/v1/courses/{$course->id}/preview?workspace_id={$workspace->id}");

        $response
            ->assertOk()
            ->assertJsonPath('data.product.learning_outcomes', $outcomes);

        $shell = $this->get($path)
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $this->assertStringContainsString('no-store', $shell->headers->get('Cache-Control'));
        $surface = "/api/v1/courses/{$course->id}/preview?workspace_id={$workspace->id}&surface=storefront";
        $preview = $this->getJson($surface)
            ->assertOk()
            ->assertJsonPath('data.product.learning_outcomes', $outcomes)
            ->assertJsonCount(1, 'data.chapters.0.lessons')
            ->assertJsonPath('data.chapters.0.lessons.0.title', 'Public lesson outline')
            ->assertJsonMissingPath('data.chapters.0.lessons.0.content')
            ->assertJsonMissingPath('data.chapters.0.lessons.0.video_url')
            ->assertJsonMissingPath('data.chapters.0.lessons.0.resources')
            ->assertDontSee('private.example.test')
            ->assertDontSee('Draft lesson not public');
        $this->assertStringContainsString('no-store', $preview->headers->get('Cache-Control'));

        $other = User::factory()->create();
        $otherWorkspace = (new CreateWorkspace())->createPersonalWorkspace($other);
        ActiveWorkspace::clearCache();
        $this->actingAs($other)->getJson("/api/v1/courses/{$course->id}/preview?workspace_id={$otherWorkspace->id}&surface=storefront")->assertForbidden();

    }
}
