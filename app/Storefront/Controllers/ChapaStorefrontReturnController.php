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
        $attempt = StorefrontPaymentAttempt::query()
            ->where('merchant_reference', $txRef)
            ->firstOrFail();

        $this->fulfillPlatformAttempt($attempt, $txRef);

        return $this->respondAfterReturn($attempt->fresh('order')?->order);
    }

    private function respondAfterReturn(?StorefrontOrder $order): Response|RedirectResponse
    {
        if ($order !== null && request()->isMethod('GET') && ! request()->expectsJson()) {
            return redirect()->to(StorefrontChapaReturnUrls::browserSuccessUrl($order->fresh()));
        }

        return response()->noContent();
    }

    private function fulfillPlatformAttempt(StorefrontPaymentAttempt $attempt, string $txRef): void
    {
        if (($attempt->isSuccessful() && $attempt->order?->status === 'paid')
            || !Cache::add('marketplace:return-verification:'.$attempt->id, true, 10)) {
            return;
        }

        try {
            app(StorefrontPaymentVerificationService::class)->verifyAndFulfill($txRef);
        } catch (\Throwable $exception) {
            Log::info('Platform Chapa return is awaiting payment confirmation.', [
                'tx_ref' => $txRef,
                'error' => $exception->getMessage(),
            ]);
        }
    }
}
