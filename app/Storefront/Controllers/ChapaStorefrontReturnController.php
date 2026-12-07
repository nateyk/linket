<?php

namespace App\Storefront\Controllers;

use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Models\StorefrontPaymentAttempt;
use App\Storefront\Services\StorefrontPaymentVerificationService;
use App\Storefront\Services\StorefrontChapaReturnUrls;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Response;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class ChapaStorefrontReturnController extends Controller
{
    public function handle(string $txRef): Response|RedirectResponse
    {
        $attempt = $this->verifyReturn($txRef);

        return $this->respondAfterReturn($attempt->fresh('order')?->order);
    }

    public function callback(string $txRef): Response
    {
        $this->verifyReturn($txRef);

        return response()->noContent();
    }

    private function verifyReturn(string $txRef): StorefrontPaymentAttempt
    {
        $attempt = StorefrontPaymentAttempt::query()
            ->with('order')
            ->where('merchant_reference', $txRef)
            ->firstOrFail();

        $this->fulfillPlatformAttempt($attempt, $txRef);

        return $attempt;
    }

    private function respondAfterReturn(?StorefrontOrder $order): Response|RedirectResponse
    {
        if ($order !== null && request()->isMethod('GET') && ! request()->expectsJson()) {
            return redirect()->to(StorefrontChapaReturnUrls::browserSuccessUrl($order))
                ->header('Cache-Control', 'private, no-store');
        }

        return response()->noContent();
    }

    private function fulfillPlatformAttempt(StorefrontPaymentAttempt $attempt, string $txRef): void
    {
        if (($attempt->isSuccessful() && $attempt->order?->isCompleted())
            || ! Cache::add('marketplace:buyer-verification:'.$attempt->id, true, 10)) {
            return;
        }

        try {
            app(StorefrontPaymentVerificationService::class)->verifyAndFulfill($txRef);
        } catch (\Throwable $exception) {
            Log::info('Platform Chapa return is awaiting payment confirmation.', [
                'tx_ref' => $txRef,
                'exception' => $exception::class,
            ]);
        }
    }
}
