<?php

namespace App\Providers;

use App\Actions\AppBootstrapData;
use App\Auth\Listeners\SendWelcomeEmail;
use App\Contacts\Models\PageVisit;
use App\Conversations\Models\Conversation;
use App\Files\Listeners\ConvertUploadedLinkImageToWebp;
use App\Demo\Console\ResetDemoSite;
use App\Demo\Console\SeedDemoData;
use App\Demo\Console\SeedSupportDemoData;
use App\Biolinks\Actions\CrupdateBiolink;
use App\Biolinks\Console\DisableExpiredLeapLinks;
use App\Biolinks\Models\Biolink;
use App\HelpCenter\Models\HcArticle;
use App\HelpCenter\Models\HcCategory;
use App\HelpCenter\Models\SearchTerm;
use App\Links\Models\Link;
use App\Folders\Models\Folder;
use App\LinkOverlays\Models\LinkOverlay;
use App\LinkPages\Models\LinkPage;
use App\Links\Actions\CrupdateLink;
use App\Links\Console\ArchiveExpiredLinkeables;
use App\Entitlements\Entitlements;
use App\QrCodes\Models\QrCode;
use App\Team\Models\AgentInvite;
use App\Team\Models\Group;
use App\TrackingPixels\Models\TrackingPixel;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use App\Webhooks\Models\Webhook;
use App\Tags\Models\Tag;
use App\Webhooks\Console\DeleteOldWebhookDeliveries;
use Common\Auth\Events\UserCreated;
use Common\Files\Events\FileUploaded;
use Common\Notifications\SubscribeUserToNotifications;
use Common\Auth\Models\BaseUser;
use Common\Core\Bootstrap\BootstrapData;
use Common\Domains\CustomDomain;
use Common\Pages\CustomPage;
use Common\API\PublicApiDocsFilter;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\Listeners\AttachWorkspaceToUser;
use Common\Workspaces\Models\Workspace;
use Dedoc\Scramble\Scramble;
use Dedoc\Scramble\Support\Generator\OpenApi;
use Dedoc\Scramble\Support\Generator\SecurityScheme;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use Jenssegers\Agent\Agent;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Registered;
use Illuminate\Routing\Route;
use Illuminate\Support\Str;
use App\Stores\Models\Store;
use App\Http\Middleware\AddDeprecationHeader;
use Illuminate\Support\Facades\Gate;
use Illuminate\Cookie\Middleware\EncryptCookies;
use App\Storefront\OrderRecoveryService;

const WORKSPACED_RESOURCES = [
    Link::class,
    Folder::class,
    LinkPage::class,
    Biolink::class,
    LinkOverlay::class,
    TrackingPixel::class,
    CustomDomain::class,
];

const WORKSPACE_HOME_ROUTE = '/dashboard';

class AppServiceProvider extends ServiceProvider
{
    public function boot()
    {
        // Resolve the current encrypted token for each notification, including long-running workers.
        $this->app->bind(\NotificationChannels\Telegram\Telegram::class, function ($app) {
            $httpOptions = config('services.telegram.http', []);
            $http = $app->make(\GuzzleHttp\Client::class, [
                'config' => $httpOptions + [
                    'timeout' => \NotificationChannels\Telegram\Telegram::DEFAULT_TIMEOUT,
                    'connect_timeout' => \NotificationChannels\Telegram\Telegram::DEFAULT_CONNECT_TIMEOUT,
                ],
            ]);

            return new \NotificationChannels\Telegram\Telegram(
                \App\Telegram\Support\TelegramSettings::get('token'),
                $http,
                config('services.telegram.base_uri') ?? config('services.telegram-bot-api.base_uri'),
            );
        });

        $this->excludeSensitiveClockworkRoutes();

        Event::listen(FileUploaded::class, ConvertUploadedLinkImageToWebp::class);
        $this->registerTelegramNotificationListeners();

        EncryptCookies::except([OrderRecoveryService::COOKIE, 'linket_analytics_consent']);

        $this->app->bind(BootstrapData::class, AppBootstrapData::class);

        Relation::enforceMorphMap([
            Link::MODEL_TYPE => Link::class,
            Folder::MODEL_TYPE => Folder::class,
            CustomPage::MODEL_TYPE => CustomPage::class,
            LinkPage::MODEL_TYPE => LinkPage::class,
            'store' => Store::class,
            'biolink' => Store::class,
            LinkOverlay::MODEL_TYPE => LinkOverlay::class,
            TrackingPixel::MODEL_TYPE => TrackingPixel::class,
            Webhook::MODEL_TYPE => Webhook::class,
            CustomDomain::MODEL_TYPE => CustomDomain::class,
            QrCode::MODEL_TYPE => QrCode::class,
            BaseUser::MODEL_TYPE => User::class,
            Tag::MODEL_TYPE => Tag::class,
            DigitalProduct::class => DigitalProduct::class,
            StorefrontOrder::class => StorefrontOrder::class,
            Conversation::MODEL_TYPE => Conversation::class,
            SearchTerm::MODEL_TYPE => SearchTerm::class,
            HcArticle::MODEL_TYPE => HcArticle::class,
            HcCategory::MODEL_TYPE => HcCategory::class,
            Group::MODEL_TYPE => Group::class,
            AgentInvite::MODEL_TYPE => AgentInvite::class,
            PageVisit::MODEL_TYPE => PageVisit::class,
        ]);

        Gate::policy(Store::class, \App\Biolinks\Policies\BiolinkPolicy::class);
        Gate::policy(Biolink::class, \App\Biolinks\Policies\BiolinkPolicy::class);
        Gate::policy(\App\Courses\Models\Course::class, \App\Courses\Policies\CoursePolicy::class);

        $this->app['router']->aliasMiddleware('addDeprecationHeader', AddDeprecationHeader::class);

        \Illuminate\Support\Facades\Route::bind('store', fn($v) => Store::findOrFail($v));
        \Illuminate\Support\Facades\Route::bind('biolink', fn($v) => Store::findOrFail($v));
        \Illuminate\Support\Facades\Route::bind('biolinkId', fn($v) => Store::findOrFail($v));

        Model::preventLazyLoading(!app()->isProduction());

        Workspace::creating(function (Workspace $workspace): void {
            if ($workspace->is_personal) {
                return;
            }
            $owner = User::find($workspace->owner_id);
            if (!$owner) {
                return;
            }
            $entitlements = app(Entitlements::class);
            $limit = $entitlements->limit($owner, 'max_workspaces');
            if ($limit === null) {
                return;
            }
            $count = Workspace::where('owner_id', $owner->id)->where('is_personal', false)->count();
            abort_if($count >= $limit, 422, __(
                "You've reached your :plan limit of :count workspaces.",
                ['plan' => $entitlements->planFor($owner)?->name ?? 'plan', 'count' => $limit],
            ));
        });

        Scramble::throwOnError(true);

        Scramble::configure()->withDocumentTransformers(function (
            OpenApi $openApi,
        ) {
            $openApi->secure(SecurityScheme::http('bearer'));
        });

        Scramble::registerApi('internal')->expose(
            ui: '/docs/api-internal',
            document: '/docs/api-internal.json',
        );

        Scramble::registerApi('public')
            ->routes(
                fn(Route $route) => Str::startsWith(
                    $route->uri,
                    config('scramble.api_path', 'api/v1'),
                ) && !PublicApiDocsFilter::shouldExcludeRoute($route),
            )
            ->withDocumentTransformers(function (OpenApi $document) {
                PublicApiDocsFilter::removeExcludedOperations(
                    $document,
                    excludedTags: [
                        'Admin',
                        'Comments',
                        'Followers',
                        'Files',
                        'Reports',
                        'Votes',
                        'PasswordResetLink', // laravel fortify
                    ],
                );
            });

        $this->registerCourseRoutes();
        $this->registerProductStatisticsRoutes();
    }

    private function excludeSensitiveClockworkRoutes(): void
    {
        $this->app->booted(function (): void {
            if (app()->bound('clockwork')) {
                app('clockwork')->shouldCollect()->except([
                    '/api/v1/public/(?:stores|biolinks)/[^/]+/digital-products/[^/]+/checkout',
                    '/api/v1/(?:storefront/products|digital-products)/[^/]+/checkout',
                    '/api/v1/telegram-access/.*',
                    '/integrations/telegram-access/webhook',
                ]);
            }
        });
    }

    private function registerCourseRoutes(): void
    {
        \Illuminate\Support\Facades\Route::prefix('api/v1')->middleware(['api', 'optionalAuth:sanctum', 'verified', 'verifyApiAccess'])->group(function () {
            // Creator course management
            \Illuminate\Support\Facades\Route::get('items/{digitalProduct}/course-builder', [\App\Courses\Controllers\CoursesController::class, 'showForProduct'])->whereNumber('digitalProduct');
            \Illuminate\Support\Facades\Route::get('courses/{course}', [\App\Courses\Controllers\CoursesController::class, 'show']);
            \Illuminate\Support\Facades\Route::get('courses/{course}/analytics', [\App\Courses\Controllers\CoursesController::class, 'analytics']);
            \Illuminate\Support\Facades\Route::put('courses/{course}', [\App\Courses\Controllers\CoursesController::class, 'update']);
            \Illuminate\Support\Facades\Route::post('courses/{course}/publish', [\App\Courses\Controllers\CoursesController::class, 'publish']);
            \Illuminate\Support\Facades\Route::post('courses/{course}/unpublish', [\App\Courses\Controllers\CoursesController::class, 'unpublish']);
            \Illuminate\Support\Facades\Route::post('courses/{course}/chapters/reorder', [\App\Courses\Controllers\CoursesController::class, 'reorderChapters']);
            \Illuminate\Support\Facades\Route::get('courses/{course}/preview', [\App\Courses\Controllers\CoursesController::class, 'preview']);
            \Illuminate\Support\Facades\Route::get('courses/{course}/curriculum', [\App\Courses\Controllers\StudentCoursesController::class, 'curriculum']);

            \Illuminate\Support\Facades\Route::post('courses/{course}/chapters', [\App\Courses\Controllers\ChaptersController::class, 'store']);
            \Illuminate\Support\Facades\Route::put('course-chapters/{chapter}', [\App\Courses\Controllers\ChaptersController::class, 'update']);
            \Illuminate\Support\Facades\Route::delete('course-chapters/{chapter}', [\App\Courses\Controllers\ChaptersController::class, 'destroy']);
            \Illuminate\Support\Facades\Route::post('course-chapters/{chapter}/lessons/reorder', [\App\Courses\Controllers\ChaptersController::class, 'reorderLessons']);

            \Illuminate\Support\Facades\Route::post('course-chapters/{chapter}/lessons', [\App\Courses\Controllers\LessonsController::class, 'store']);
            \Illuminate\Support\Facades\Route::get('course-lessons/{lesson}', [\App\Courses\Controllers\LessonsController::class, 'show']);
            \Illuminate\Support\Facades\Route::put('course-lessons/{lesson}', [\App\Courses\Controllers\LessonsController::class, 'update']);
            \Illuminate\Support\Facades\Route::delete('course-lessons/{lesson}', [\App\Courses\Controllers\LessonsController::class, 'destroy']);
            \Illuminate\Support\Facades\Route::post('course-lessons/{lesson}/duplicate', [\App\Courses\Controllers\LessonsController::class, 'duplicate']);
            \Illuminate\Support\Facades\Route::post('course-lessons/{lesson}/move', [\App\Courses\Controllers\LessonsController::class, 'move']);

            \Illuminate\Support\Facades\Route::post('course-lessons/{lesson}/resources', [\App\Courses\Controllers\LessonResourcesController::class, 'store']);
            \Illuminate\Support\Facades\Route::delete('course-lesson-resources/{resource}', [\App\Courses\Controllers\LessonResourcesController::class, 'destroy']);
            \Illuminate\Support\Facades\Route::get('course-lesson-resources/{resource}/download', [\App\Courses\Controllers\LessonResourcesController::class, 'download']);

            \Illuminate\Support\Facades\Route::post('course-lessons/{lesson}/quiz', [\App\Courses\Controllers\QuizzesController::class, 'store']);
            \Illuminate\Support\Facades\Route::put('quizzes/{quiz}', [\App\Courses\Controllers\QuizzesController::class, 'update']);
            \Illuminate\Support\Facades\Route::delete('quizzes/{quiz}', [\App\Courses\Controllers\QuizzesController::class, 'destroy']);

        });

        \Illuminate\Support\Facades\Route::prefix('api/v1')->middleware(['api', 'optionalAuth:sanctum'])->group(function () {
            // Student (optionalAuth for test compat, controller handles 401)
            \Illuminate\Support\Facades\Route::get('course-lessons/{lesson}/quiz', [\App\Courses\Controllers\QuizzesController::class, 'show']);
            \Illuminate\Support\Facades\Route::post('quizzes/{quiz}/attempts', [\App\Courses\Controllers\QuizAttemptsController::class, 'store']);
            \Illuminate\Support\Facades\Route::get('quizzes/{quiz}/attempts', [\App\Courses\Controllers\QuizAttemptsController::class, 'index']);
            \Illuminate\Support\Facades\Route::get('my-courses', [\App\Courses\Controllers\StudentCoursesController::class, 'myCourses']);
            \Illuminate\Support\Facades\Route::get('courses/{course}/learn', [\App\Courses\Controllers\StudentCoursesController::class, 'show']);
            \Illuminate\Support\Facades\Route::get('courses/{course}/learn/lessons/{lesson}', [\App\Courses\Controllers\StudentCoursesController::class, 'lesson']);
            \Illuminate\Support\Facades\Route::get('course-lessons/{lesson}/video', [\App\Courses\Controllers\StudentCoursesController::class, 'video'])->name('courses.lesson-video');
            \Illuminate\Support\Facades\Route::post('course-lessons/{lesson}/complete', [\App\Courses\Controllers\LessonProgressController::class, 'complete']);
            \Illuminate\Support\Facades\Route::post('course-lessons/{lesson}/uncomplete', [\App\Courses\Controllers\LessonProgressController::class, 'uncomplete']);
            \Illuminate\Support\Facades\Route::get('courses/{course}/progress', [\App\Courses\Controllers\LessonProgressController::class, 'progress']);
        });

        // Public curriculum (no auth). The "api" group is required here so
        // SubstituteBindings runs and {course} resolves to a Course model.
        \Illuminate\Support\Facades\Route::prefix('api/v1/public')->middleware(['api'])->group(function () {
            \Illuminate\Support\Facades\Route::get('courses/{course}/curriculum', [\App\Courses\Controllers\StudentCoursesController::class, 'curriculum']);
        });
    }

    private function registerProductStatisticsRoutes(): void
    {
        \Illuminate\Support\Facades\Route::prefix('api/v1')->middleware(['api', 'optionalAuth:sanctum', 'verified', 'verifyApiAccess'])->group(function () {
            // Creator product statistics
            \Illuminate\Support\Facades\Route::get('items/{digitalProduct}/statistics', \App\Storefront\Controllers\DigitalProductStatisticsController::class);
            // Admin product statistics
            \Illuminate\Support\Facades\Route::get('admin/items/{digitalProduct}/statistics', \App\Storefront\Controllers\AdminDigitalProductStatisticsController::class);
        });
    }

    private function registerTelegramNotificationListeners(): void
    {
        Event::listen(
            \Illuminate\Notifications\Events\NotificationSending::class,
            function (\Illuminate\Notifications\Events\NotificationSending $event): ?bool {
                if ($event->channel === 'telegram' && !\App\Telegram\Support\TelegramSettings::isOperational()) {
                    return false;
                }

                return null;
            },
        );
        Event::listen(\Illuminate\Notifications\Events\NotificationSent::class,
            fn (\Illuminate\Notifications\Events\NotificationSent $event) => app(\App\Telegram\Listeners\TelegramDeliveryMonitor::class)->sent($event));
        Event::listen(\Illuminate\Notifications\Events\NotificationFailed::class,
            fn (\Illuminate\Notifications\Events\NotificationFailed $event) => app(\App\Telegram\Listeners\TelegramDeliveryMonitor::class)->failed($event));
    }

    public function register()
    {
        $this->app->bind(\App\CreatorAi\Forecasting\ImmutableForecastManifestReader::class,
            \App\CreatorAi\Forecasting\S3ComplianceForecastManifestReader::class);
        Scramble::ignoreDefaultRoutes();

        $this->commands([
            \App\Console\Commands\DrainNotificationOutbox::class,
            ResetDemoSite::class,
            SeedDemoData::class,
            SeedSupportDemoData::class,
            DeleteOldWebhookDeliveries::class,
            \App\Telegram\Commands\PruneTelegramRecords::class,
            \App\Telegram\Commands\DrainTelegramDeliveries::class,
            \App\TelegramAccess\Commands\DrainTelegramAccess::class,
            \App\TelegramAccess\Commands\ConfigureTelegramAccessQaWebhook::class,
            ArchiveExpiredLinkeables::class,
            DisableExpiredLeapLinks::class,
            \App\Storefront\Commands\ReconcileMarketplaceFinancesCommand::class,
            \App\Storefront\Commands\AuditIndependentMarketplaceFinancesCommand::class,
            \App\Storefront\Commands\AuditChapaV1TestModeCommand::class,
        ]);

        $this->app->singleton(Agent::class, function () {
            return new Agent();
        });

        $this->app->singleton(\App\Payments\Chapa\LinketChapaManager::class);

        Event::listen(Login::class, AttachWorkspaceToUser::class);
        Event::listen(Login::class, \App\Courses\Listeners\ClaimCourseEnrollmentsOnLogin::class);
        Event::listen(Registered::class, AttachWorkspaceToUser::class);
        Event::listen(Registered::class, SendWelcomeEmail::class);
        Event::listen(\Illuminate\Auth\Events\Verified::class, \App\Courses\Listeners\ClaimCourseEnrollmentsOnVerified::class);

        Event::listen(UserCreated::class, function (UserCreated $e) {
            $workspace = (new CreateWorkspace())->createPersonalWorkspace(
                $e->user,
            );

            (new CrupdateBiolink())->execute([
                'name' => Str::limit(trim($e->user->username ?: $e->user->name ?: Str::before((string) $e->user->email, '@')) ?: 'Creator', 94, '') . ' Store',
                'user_id' => $e->user->id,
                'workspace_id' => $workspace->id,
            ]);

            if (isset($e->data['registration_data'])) {
                $data = json_decode(
                    base64_decode($e->data['registration_data']),
                    true,
                );
                if (isset($data['long_url'])) {
                    (new CrupdateLink())->execute([
                        'long_url' => $data['long_url'],
                        'user_id' => $e->user->id,
                        'workspace_id' => $workspace->id,
                    ]);
                }
            }

            $this->seedNotificationSubscriptions($e->user);
        });
    }

    private function seedNotificationSubscriptions(User $user): void
    {
        // Agents/admins always get ticket subscription rows so helpdesk
        // whereNeedsNotificationFor() can resolve recipients. Creators only
        // auto-subscribe when NOTIF_SUBS_ENABLED, and only to non-agent notifs.
        if ($this->shouldSkipNotificationSeeding($user)) {
            return;
        }

        try {
            (new SubscribeUserToNotifications())->execute(
                $user,
                $this->notificationIdsForSeeding($user),
            );
        } catch (\Throwable $e) {
            report($e);
        }
    }

    private function shouldSkipNotificationSeeding(User $user): bool
    {
        if ($this->userIsHelpdeskStaff($user)) {
            return false;
        }

        return ! (bool) config('app.notif_subs_integrated');
    }

    /**
     * @return list<string>|null
     */
    private function notificationIdsForSeeding(User $user): ?array
    {
        if ($this->userIsHelpdeskStaff($user)) {
            return null;
        }

        return ['W01'];
    }

    private function userIsHelpdeskStaff(User $user): bool
    {
        if ($user->type === 'admin') {
            return true;
        }

        if (! method_exists($user, 'isAgent')) {
            return false;
        }

        return $user->isAgent();
    }
}
