<?php

namespace App\Storefront\Controllers;

use App\Courses\Models\Course;
use App\Courses\Models\Enrollment;
use App\Courses\Models\Lesson;
use App\Courses\Resources\CourseResource;
use App\Courses\Resources\LessonResource;
use App\Courses\Services\EnrollmentService;
use App\Courses\Services\PortalCourseAccess;
use App\Courses\Services\ProgressService;
use App\Payments\Documents\BillingDocument;
use App\Storefront\Models\DownloadEntitlement;
use App\Storefront\Models\DigitalProductOrderRecoveryDelivery;
use App\Storefront\Models\ProductReview;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\OrderRecoveryService;
use App\Storefront\AccountPurchaseAccess;
use App\Courses\Controllers\StudentCoursesController;
use Illuminate\Database\Eloquent\Builder;
use App\Storefront\Jobs\SendStorefrontReviewNotification;
use App\Storefront\Jobs\SendStorefrontReceipt;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;

class CustomerOrderPortalController extends Controller
{
    public function requestCode(Request $request): array
    {
        $email = $request->input('email');
        if (is_string($email)) {
            app(OrderRecoveryService::class)->request($email, (string) $request->ip());
        }

        return [
            'message' => __('If paid purchases match that email address, we will send a sign-in code shortly.'),
        ];
    }

    public function verifyCode(Request $request)
    {
        $email = $request->input('email');
        $code = $request->input('code');
        $result = is_string($email) && (is_string($code) || is_int($code))
            ? app(OrderRecoveryService::class)->verifyCode($email, (string) $code)
            : null;

        abort_unless($result, 422, __('That sign-in code is invalid or has expired.'));

        [$recovery, $sessionToken] = $result;
        $secure = $request->isSecure() || app()->environment('production');

        return response()->json(['message' => __('You are signed in.')])->withCookie(cookie(
            OrderRecoveryService::COOKIE,
            "{$recovery->uuid}.{$sessionToken}",
            60 * 24 * 30,
            '/',
            null,
            $secure,
            true,
            false,
            'lax',
        ));
    }

    public function accountLibrary(Request $request)
    {
        $access = app(AccountPurchaseAccess::class);
        $user = $access->user($request);
        app(\App\Courses\Services\CourseClaimService::class)->claimForUser($user);
        $orders = $access->orders($user, paidOnly: false)->get();
        $courses = app(StudentCoursesController::class)->myCourses($request)->getData(true)['data'];

        return response()->json([
            'courses' => $courses,
            'orders' => $orders->map(fn (StorefrontOrder $order) => $this->orderData($order, account: true))->values(),
        ])->header('Cache-Control', 'no-store, private');
    }

    public function accountCourse(Request $request, Course $course)
    {
        $this->requireAccountEnrollment($request, $course);

        return app(StudentCoursesController::class)->show($request, $course);
    }

    public function accountLesson(Request $request, Course $course, Lesson $lesson)
    {
        $this->requireAccountEnrollment($request, $course);

        return app(StudentCoursesController::class)->lesson($request, $course, $lesson);
    }

    public function accountCompleteLesson(Request $request, Course $course, Lesson $lesson)
    {
        $this->requireAccountEnrollment($request, $course);
        abort_unless((int) $lesson->course_id === (int) $course->id, 404);

        return app(\App\Courses\Controllers\LessonProgressController::class)->complete($request, $lesson);
    }

    private function requireAccountEnrollment(Request $request, Course $course): void
    {
        $user = app(AccountPurchaseAccess::class)->user($request);
        abort_if($request->boolean('preview'), 403);
        // A direct link must work without first loading the library.
        app(\App\Courses\Services\CourseClaimService::class)->claimForUser($user);
        abort_unless(app(EnrollmentService::class)->isEnrolled($course, $user->id), 404);
    }

    public function purchases(Request $request): array
    {
        $orders = app(OrderRecoveryService::class)->paidOrders($this->recovery($request))->get();

        return [
            'orders' => $orders->map(fn (StorefrontOrder $order) => $this->orderData($order))->values(),
        ];
    }

    public function library(Request $request): array
    {
        $recovery = $this->recovery($request);
        $orders = app(OrderRecoveryService::class)->paidOrders($recovery)->get();
        $portalAccess = app(PortalCourseAccess::class);
        $progress = app(ProgressService::class);
        $hash = $portalAccess->emailHash($recovery);

        foreach ($orders as $order) {
            if (($order->product?->type ?? null) === 'course') {
                app(EnrollmentService::class)->grantFromPortalOrder($order);
            }
        }

        $enrollments = Enrollment::query()
            ->where('portal_email_hash', $hash)
            ->whereIn('storefront_order_id', $orders->pluck('id'))
            ->where('status', 'active')
            ->with([
                'course.product.cover',
                'course.product.creator',
                'course.instructor',
            ])
            ->get();

        $courses = $enrollments->map(function (Enrollment $enrollment) use ($progress, $hash) {
            $course = $enrollment->course;
            $product = $course?->product;
            if (!$course || !$product) {
                return null;
            }

            $completed = $progress->completedCountForPortal($course, $hash);
            $next = $progress->nextIncompleteLessonForPortal($course, $hash);
            $creator = $course->instructor ?? $product->creator;

            return [
                'enrollment_id' => $enrollment->id,
                'course_id' => $course->id,
                'product_id' => $product->id,
                'title' => $product->title,
                'cover' => $product->cover ? ['url' => $product->cover->url] : null,
                'creator_name' => $creator?->name,
                'total_lessons' => $progress->totalPublished($course),
                'percent' => $progress->progressPercentForPortal($course, $hash),
                'completed' => $completed,
                'lessons_done' => $completed,
                'next_lesson_id' => $next?->id,
                'next_lesson_title' => $next?->title,
                'enrolled_at' => $enrollment->enrolled_at,
                'completed_at' => $enrollment->completed_at,
            ];
        })->filter()->values();

        return [
            'courses' => $courses,
            'orders' => $orders->map(fn (StorefrontOrder $order) => $this->orderData($order))->values(),
        ];
    }

    public function course(Request $request, Course $course)
    {
        $recovery = $this->recovery($request);
        $portalAccess = app(PortalCourseAccess::class);
        abort_unless($portalAccess->canAccessCourse($recovery, $course), 403, __('You do not have access to this course.'));
        $portalAccess->ensureEnrollment($recovery, $course);

        $hash = $portalAccess->emailHash($recovery);
        $course->load([
            'product.cover',
            'product.creator',
            'instructor',
            'chapters' => fn ($q) => $q->orderBy('sort_order'),
            'chapters.lessons' => function ($q) {
                $q->where('status', 'published')->orderBy('sort_order')->with(['resources.file', 'videoFile']);
            },
        ]);

        $progress = app(ProgressService::class);
        $completedIds = $progress->completedLessonIdsForPortal($hash, $course);
        $total = $progress->totalPublished($course);
        $completedCount = count(array_intersect($completedIds, $course->chapters->flatMap->lessons->pluck('id')->all()));
        $unlockedLessonIds = [];
        foreach ($course->chapters->flatMap->lessons as $lesson) {
            $unlocked = ! $course->require_sequential_completion
                || $portalAccess->isLessonUnlocked($recovery, $course, $lesson);
            $lesson->setAttribute('locked', ! $unlocked);
            if ($unlocked) {
                $unlockedLessonIds[] = $lesson->id;
            }
        }

        $instructorUser = $course->instructor ?? $course->product?->creator;
        $data = (new CourseResource($course))->toArray($request);
        $data['progress'] = [
            'total' => $total,
            'completed' => $completedCount,
            'percent' => $progress->progressPercentForPortal($course, $hash),
            'completed_lesson_ids' => $completedIds,
        ];
        $data['next_lesson_id'] = $progress->nextIncompleteLessonForPortal($course, $hash)?->id;
        $data['unlocked_lesson_ids'] = $unlockedLessonIds;
        $data['instructor'] = $instructorUser
            ? [
                'name' => $instructorUser->name,
                'avatar_url' => $instructorUser->image,
            ]
            : null;

        return ['data' => $data];
    }

    public function lesson(Request $request, Course $course, Lesson $lesson)
    {
        $recovery = $this->recovery($request);
        abort_unless((int) $lesson->course_id === (int) $course->id, 404);
        abort_unless(
            app(PortalCourseAccess::class)->canAccessLesson($recovery, $lesson),
            403,
            __('This lesson is locked. Complete prior lessons first.'),
        );

        $lesson->load(['resources.file', 'videoFile', 'chapter']);

        return new LessonResource($lesson);
    }

    public function completeLesson(Request $request, Course $course, Lesson $lesson)
    {
        $recovery = $this->recovery($request);
        abort_unless((int) $lesson->course_id === (int) $course->id, 404);
        $portalAccess = app(PortalCourseAccess::class);
        abort_unless($portalAccess->canAccessLesson($recovery, $lesson), 403, __('This lesson is locked.'));

        $hash = $portalAccess->emailHash($recovery);
        $progress = app(ProgressService::class)->completeForPortal($hash, $lesson);

        return [
            'data' => [
                'lesson_id' => $lesson->id,
                'completed_at' => $progress->completed_at?->toIso8601String(),
                'next_lesson_id' => app(ProgressService::class)->nextIncompleteLessonForPortal($course, $hash)?->id,
            ],
        ];
    }

    public function download(Request $request, string $order, DownloadEntitlement $entitlement): array
    {
        $storefrontOrder = $this->paidOrderQuery($request)
            ->where('uuid', $order)
            ->firstOrFail();

        abort_unless($entitlement->storefront_order_id === $storefrontOrder->id, 404);
        abort_if($entitlement->revoked_at || $entitlement->expires_at->isPast(), 410, __('This protected download is no longer available.'));
        abort_if($entitlement->download_count >= $entitlement->download_limit, 410, __('This protected download has reached its limit.'));

        return [
            'url' => URL::temporarySignedRoute('storefront.download', $entitlement->expires_at, ['token' => $entitlement->token]),
        ];
    }

    public function receipt(Request $request, string $order): Response|RedirectResponse
    {
        $purchase = null;
        if (!$this->isAccountRequest($request) && $request->user('web')?->email_verified_at) {
            // Historic receipt bookmarks also work for the owning account.
            $access = app(AccountPurchaseAccess::class);
            $purchase = $access->orders($access->user($request))->with(['items', 'creator'])
                ->where('uuid', $order)->first();
        }

        if (!$purchase) {
            if (!$this->isAccountRequest($request) && !app(OrderRecoveryService::class)->current($request)) {
                return redirect()->route('myportal', ['recovery' => '1'])->header('Cache-Control', 'no-store, private');
            }
            $purchase = $this->paidOrderQuery($request)
                ->with(['items', 'creator'])
                ->where('uuid', $order)
                ->firstOrFail();
        }

        $items = $purchase->items->map(static fn ($item): array => [
            'description' => $item->title,
            'quantity' => $item->quantity,
            'unitAmount' => $item->unit_amount_cents,
        ])->values()->all();

        $total = $purchase->gross_amount_cents;
        if ($items === []) {
            $items[] = [
                'description' => $purchase->product?->title ?? __('Digital purchase'),
                'quantity' => 1,
                'unitAmount' => $total,
            ];
        }

        return BillingDocument::pdf([
            'title' => $total > 0 ? __('Purchase receipt') : __('Order confirmation'),
            'reference' => $purchase->uuid,
            'date' => $purchase->paid_at?->timezone('Africa/Addis_Ababa')->format('Y-m-d H:i T'),
            'buyerName' => $purchase->buyer_name,
            'buyerEmail' => $purchase->buyer_email,
            'sellerName' => $purchase->creator?->name ?? 'Linket',
            'paymentReference' => $total > 0 ? $purchase->chapa_tx_ref : null,
            'paymentMethod' => $purchase->payment_gateway === 'chapa' ? 'Chapa' : null,
            'items' => $items,
            'total' => $total,
            'totalLabel' => __('Amount paid'),
            'currency' => strtoupper($purchase->currency),
            'note' => __('This document is not a tax invoice.'),
        ], "linket-order-{$purchase->uuid}.pdf");
    }

    public function resendReceipt(Request $request, string $order): array
    {
        $account = $this->isAccountRequest($request);
        $recovery = $account ? null : $this->recovery($request);
        $storefrontOrder = $this->paidOrderQuery($request)->where('uuid', $order)->firstOrFail();
        if ($account) {
            $buyer = app(AccountPurchaseAccess::class)->user($request);
            abort_unless(
                app(OrderRecoveryService::class)->emailHash((string) $buyer->email)
                    === app(OrderRecoveryService::class)->emailHash((string) $storefrontOrder->buyer_email),
                403,
                __('Use purchase recovery to resend a receipt to a different email.'),
            );
        }
        $key = "customer-order-portal:receipt:{$storefrontOrder->id}";

        abort_if(RateLimiter::tooManyAttempts($key, 1), 429, __('Please wait before requesting another receipt.'));
        RateLimiter::hit($key, 600);

        $email = $recovery?->email ?? $storefrontOrder->buyer_email;
        $delivery = DigitalProductOrderRecoveryDelivery::create([
            'digital_product_order_recovery_id' => $recovery?->id,
            'storefront_order_id' => $storefrontOrder->id,
            'email_hash' => app(OrderRecoveryService::class)->emailHash((string) $email),
            'masked_email' => app(OrderRecoveryService::class)->maskEmail((string) $email),
            'event' => 'receipt_email',
            'status' => 'queued',
        ]);
        SendStorefrontReceipt::dispatch($storefrontOrder->id, true, $delivery->id)->onQueue('mail');

        return ['message' => __('Your receipt is being sent.')];
    }

    public function review(Request $request, string $order)
    {
        abort_unless(settings('storefront.reviews_enabled', false), 404);
        $data = $request->validate([
            'stars' => ['required', 'integer', 'min:1', 'max:5'],
            'title' => ['nullable', 'string', 'max:120'],
            'review' => ['nullable', 'string', 'max:5000'],
        ]);
        $created = false;

        $review = DB::transaction(function () use ($request, $order, $data, &$created) {
            $storefrontOrder = $this->paidOrderQuery($request)
                ->where('uuid', $order)
                ->lockForUpdate()
                ->firstOrFail();
            abort_unless($storefrontOrder->product, 404, __('This product is no longer available for review.'));

            $existing = ProductReview::query()->where('storefront_order_id', $storefrontOrder->id)->first();

            if ($existing) {
                $existing->update([
                    'review' => $data['review'] ?? null,
                    'title' => $data['title'] ?? null,
                    'recommend' => $data['stars'] >= 4,
                    'approved' => $existing->hidden_at === null,
                ]);
                $existing->ratings()->where('key', 'overall')->first()?->update(['value' => $data['stars']]);

                return $existing;
            }

            $created = true;
            $review = $storefrontOrder->product->addReview([
                'review' => $data['review'] ?? null,
                'recommend' => $data['stars'] >= 4,
                'approved' => true,
                'ratings' => ['overall' => $data['stars']],
            ]);
            $review->forceFill([
                'storefront_order_id' => $storefrontOrder->id,
                'buyer_email' => $storefrontOrder->buyer_email,
                'buyer_name' => $storefrontOrder->buyer_name,
                'title' => $data['title'] ?? null,
            ])->save();

            return $review;
        });

        if ($created) {
            SendStorefrontReviewNotification::dispatch($review->id)->afterCommit();
        }

        return ['review' => [
            'stars' => $data['stars'],
            'title' => $review->title,
            'review' => $review->review,
        ]];
    }

    private function recovery(Request $request)
    {
        $recovery = app(OrderRecoveryService::class)->current($request);
        abort_unless($recovery, 403, __('Your portal session has expired. Request a new code to continue.'));

        return $recovery;
    }

    private function isAccountRequest(Request $request): bool
    {
        return $request->routeIs('account.purchases.*');
    }

    private function paidOrderQuery(Request $request): Builder
    {
        if ($this->isAccountRequest($request)) {
            $access = app(AccountPurchaseAccess::class);
            return $access->orders($access->user($request));
        }

        return app(OrderRecoveryService::class)->paidOrders($this->recovery($request));
    }

    private function orderData(StorefrontOrder $order, bool $account = false): array
    {
        $product = $order->product;
        $productType = $product?->type;
        $paid = $order->isPaid();
        $courseId = $paid && $productType === 'course' ? $product?->course?->id : null;

        return [
            'id' => $order->uuid,
            'product_title' => $product?->title,
            'product_cover' => $product?->cover?->url,
            'product_type' => $productType,
            'course_id' => $courseId,
            'currency' => $order->currency,
            'gross_amount_cents' => $order->gross_amount_cents,
            'paid_at' => $order->paid_at?->toIso8601String(),
            'status' => $order->statusLabel(),
            'receipt_url' => $paid ? route($account ? 'account.purchases.receipt' : 'myportal.purchase.receipt', ['order' => $order->uuid], absolute: false) : null,
            'receipt_sent_at' => $order->receipt_sent_at?->toIso8601String(),
            'review' => $order->review ? [
                'stars' => $order->review->ratings->firstWhere('key', 'overall')?->value,
                'title' => $order->review->title,
                'review' => $order->review->review,
            ] : null,
            'downloads' => ($paid ? $order->entitlements : collect())
                ->map(fn (DownloadEntitlement $entitlement) => [
                    'id' => $entitlement->id,
                    'name' => $entitlement->file?->getNameWithExtension(),
                    'remaining_downloads' => max(0, $entitlement->download_limit - $entitlement->download_count),
                    'expires_at' => $entitlement->expires_at?->toIso8601String(),
                    'available' => (bool) ($entitlement->file && !$entitlement->revoked_at && !$entitlement->expires_at?->isPast() && $entitlement->download_count < $entitlement->download_limit),
                ])
                ->values(),
        ];
    }
}
