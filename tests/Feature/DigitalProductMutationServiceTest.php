<?php

namespace Tests\Feature;

use App\Models\User;
use App\Storefront\DigitalProductMutationService;
use Common\Files\FileEntry;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class DigitalProductMutationServiceTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();

        parent::tearDown();
    }

    public function testCreatesProductAndSynchronizesItsFiles(): void
    {
        $creator = $this->createCreator();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $file = $this->createFile($creator, $workspace);
        ActiveWorkspace::clearCache();
        $this->actingAs($creator);

        $product = app(DigitalProductMutationService::class)->create(
            [
                'title' => 'Guide',
                'price_cents' => 1000,
                'file_ids' => [$file->id],
            ],
            $creator,
            null,
        );

        $this->assertSame($workspace->id, $product->workspace_id);
        $this->assertSame([$file->id], $product->files()->pluck('file_entries.id')->all());
    }

    public function testGenericMutationsCannotCreateOrPublishApprovedProductsDirectly(): void
    {
        $creator = $this->createCreator();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        ActiveWorkspace::clearCache();
        $this->actingAs($creator);

        $service = app(DigitalProductMutationService::class);
        $product = $service->create([
            'title' => 'Draft only',
            'price_cents' => 1000,
            'status' => 'approved',
        ], $creator, null);
        $updated = $service->update($product, ['status' => 'approved'], null);

        $this->assertSame($workspace->id, $updated->workspace_id);
        $this->assertSame('draft', $updated->status);
    }

    public function testRejectsFileFromAnotherWorkspace(): void
    {
        $creator = $this->createCreator();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $foreignCreator = $this->createCreator();
        $foreignWorkspace = (new CreateWorkspace())->createPersonalWorkspace($foreignCreator);
        $foreignFile = $this->createFile($foreignCreator, $foreignWorkspace);
        ActiveWorkspace::clearCache();
        $this->actingAs($creator);

        try {
            app(DigitalProductMutationService::class)->create(
                [
                    'title' => 'Guide',
                    'price_cents' => 1000,
                    'file_ids' => [$foreignFile->id],
                ],
                $creator,
                null,
            );

            $this->fail('Expected a cross-workspace file to be rejected.');
        } catch (HttpException $exception) {
            $this->assertSame(422, $exception->getStatusCode());
        }

        $this->assertDatabaseMissing('digital_products', [
            'workspace_id' => $workspace->id,
            'title' => 'Guide',
        ]);
    }

    public function testUpdatePreservesCourseFilesWhenFileIdsAreOmitted(): void
    {
        $creator = $this->createCreator();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $file = $this->createFile($creator, $workspace);
        ActiveWorkspace::clearCache();
        $this->actingAs($creator);
        $product = $this->createCourseProduct($creator, $file);

        $updated = app(DigitalProductMutationService::class)->update(
            $product,
            ['title' => 'Updated course'],
            null,
        );

        $this->assertSame([$file->id], $updated->files()->pluck('file_entries.id')->all());
    }

    public function testUpdateClearsCourseFilesWhenFileIdsAreExplicitlyEmpty(): void
    {
        $creator = $this->createCreator();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $file = $this->createFile($creator, $workspace);
        ActiveWorkspace::clearCache();
        $this->actingAs($creator);
        $product = $this->createCourseProduct($creator, $file);

        $updated = app(DigitalProductMutationService::class)->update(
            $product,
            ['file_ids' => []],
            null,
        );

        $this->assertSame([], $updated->files()->pluck('file_entries.id')->all());
    }

    public function testExistingAttachmentSurvivesLowerLimitButNewOversizedFileIsRejected(): void
    {
        $creator = $this->createCreator();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $existingFile = $this->createFile($creator, $workspace);
        $newFile = $this->createFile($creator, $workspace);
        ActiveWorkspace::clearCache();
        $this->actingAs($creator);
        $service = app(DigitalProductMutationService::class);

        $product = $service->create([
            'title' => 'Guide',
            'price_cents' => 1000,
            'file_ids' => [$existingFile->id],
        ], $creator, null);

        $updated = $service->update($product, [
            'title' => 'Updated guide',
            'file_ids' => [$existingFile->id],
        ], 512);

        $this->assertSame([$existingFile->id], $updated->files()->pluck('file_entries.id')->all());

        try {
            $service->update($updated, [
                'file_ids' => [$existingFile->id, $newFile->id],
            ], 512);
            $this->fail('Expected a new oversized attachment to be rejected.');
        } catch (HttpException $exception) {
            $this->assertSame(422, $exception->getStatusCode());
        }

        $this->assertSame([$existingFile->id], $product->fresh()->files()->pluck('file_entries.id')->all());
    }

    private function createCreator(): User
    {
        $token = Str::lower(Str::random(12));

        return User::query()->forceCreate([
            'name' => 'Creator ' . $token,
            'username' => $token,
            'email' => "{$token}@example.test",
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
    }

    private function createFile(User $creator, Workspace $workspace): FileEntry
    {
        return FileEntry::query()->create([
            'name' => 'guide.pdf',
            'file_name' => (string) Str::uuid(),
            'file_size' => 1024,
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'type' => 'file',
            'public' => false,
            'user_id' => (string) $creator->id,
            'disk_prefix' => 'digital-products',
            'workspace_id' => $workspace->id,
        ]);
    }

    private function createCourseProduct(User $creator, FileEntry $file): \App\Storefront\Models\DigitalProduct
    {
        return app(DigitalProductMutationService::class)->create(
            [
                'title' => 'Course',
                'price_cents' => 1000,
                'type' => 'course',
                'file_ids' => [$file->id],
            ],
            $creator,
            null,
        );
    }
}
