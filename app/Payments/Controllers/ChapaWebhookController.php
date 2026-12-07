<?php

namespace App\Payments\Controllers;

use App\Payments\ChapaGateway;
use App\Payments\ChapaWebhookDeliveryLogger;
use App\Payments\ChapaPaymentFulfillment;
use App\Payments\Models\PaymentTransaction;
use App\Payments\PaymentVerificationException;
use App\Storefront\Models\StorefrontPaymentAttempt;
use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Services\StorefrontPaymentVerificationService;
use App\Storefront\Services\StorefrontPayoutProcessingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

class ChapaWebhookController extends Controller
{
    public function handle(Request $request): JsonResponse
    {
        $deliveryLogger = app(ChapaWebhookDeliveryLogger::class);
        $signatureIsValid = app(ChapaGateway::class)->signatureIsValid($request);

        if (!$signatureIsValid) {
            $deliveryLogger->record(null, false, 'rejected', 'invalid_signature');
            Log::warning('Rejected Chapa webhook signature.', ['ip' => $request->ip()]);
            return response()->json(['message' => 'Invalid Chapa signature.'], 403);
        }

        $txRef = $this->transactionReference($request);
        if (!is_string($txRef) || blank($txRef)) {
            $deliveryLogger->record(null, true, 'rejected', 'missing_tx_ref');
            return response()->json(['message' => 'Missing Chapa transaction reference.'], 422);
        }

        $transaction = PaymentTransaction::query()->where('tx_ref', $txRef)->first();
        if ($transaction) {
            return $this->handleSubscriptionPayment($transaction, $txRef, $deliveryLogger);
        }

        $attempt = StorefrontPaymentAttempt::query()->where('merchant_reference', $txRef)->first();
        if ($attempt) {
            return $this->handleMarketplacePayment($attempt, $txRef, $deliveryLogger);
        }

        if (Schema::hasTable('storefront_payout_intents')) {
            $payoutIntent = StorefrontPayoutIntent::query()
                ->where('merchant_reference', $txRef)
                ->orWhere('chapa_reference', $txRef)
                ->first();
            if ($payoutIntent) {
                return $this->handlePayoutTransfer($payoutIntent, $txRef, $deliveryLogger);
            }
        }

        $deliveryLogger->record($txRef, true, 'rejected', 'unknown_tx_ref');
        return response()->json(['message' => 'Unknown transaction.'], 404);
    }

    private function handleSubscriptionPayment(
        PaymentTransaction $transaction,
        string $txRef,
        ChapaWebhookDeliveryLogger $deliveryLogger,
    ): JsonResponse {
        if ($transaction->status === 'paid') {
            $deliveryLogger->record($txRef, true, 'duplicate');
            return response()->json(['message' => 'Already processed.']);
        }

        try {
            app(ChapaPaymentFulfillment::class)->fulfill(
                $transaction,
                app(ChapaGateway::class)->verify($transaction),
            );
        } catch (PaymentVerificationException $e) {
            app(ChapaPaymentFulfillment::class)->recordVerificationFailure($transaction, $e);
            $deliveryLogger->record($txRef, true, 'failed', $e->reason);
            Log::warning('Chapa payment verification mismatch.', ['tx_ref' => $txRef, 'reason' => $e->reason]);
            return response()->json(['message' => 'Payment verification failed.'], 422);
        } catch (\Throwable $e) {
            $deliveryLogger->record($txRef, true, 'failed', 'verification_error');
            Log::warning('Chapa payment verification failed.', ['tx_ref' => $txRef, 'message' => $e->getMessage()]);
            return response()->json(['message' => 'Payment verification failed.'], 422);
        }

        $deliveryLogger->record($txRef, true, 'fulfilled');

        return response()->json(['message' => 'Payment processed.']);
    }

    private function handleMarketplacePayment(
        StorefrontPaymentAttempt $attempt,
        string $txRef,
        ChapaWebhookDeliveryLogger $deliveryLogger,
    ): JsonResponse {
        if ($attempt->isSuccessful()) {
            $deliveryLogger->record($txRef, true, 'duplicate');
            return response()->json(['message' => 'Already processed.']);
        }

        try {
            $order = app(StorefrontPaymentVerificationService::class)->verifyAndFulfill($txRef);
        } catch (PaymentVerificationException) {
            $deliveryLogger->record($txRef, true, 'processed');

            return response()->json(['message' => 'Payment is pending.'], 202);
        } catch (\Throwable $e) {
            $deliveryLogger->record($txRef, true, 'failed', 'verification_error');
            Log::warning('Chapa marketplace payment verification failed.', ['tx_ref' => $txRef, 'message' => $e->getMessage()]);
            return response()->json(['message' => 'Payment verification failed.'], 422);
        }

        $deliveryLogger->record($txRef, true, $order->isCompleted() ? 'fulfilled' : 'processed');

        return response()->json(['message' => 'Payment processed.']);
    }

    private function handlePayoutTransfer(
        StorefrontPayoutIntent $intent,
        string $txRef,
        ChapaWebhookDeliveryLogger $deliveryLogger,
    ): JsonResponse {
        if ($intent->isSuccessful() || $intent->isFailed()) {
            $deliveryLogger->record($txRef, true, 'duplicate');
            return response()->json(['message' => 'Already processed.']);
        }

        try {
            $intent = app(StorefrontPayoutProcessingService::class)->verifyPayout($intent);
        } catch (\Throwable $e) {
            $deliveryLogger->record($txRef, true, 'failed', 'verification_error');
            Log::warning('Chapa payout webhook verification failed.', ['tx_ref' => $txRef, 'message' => $e->getMessage()]);
            return response()->json(['message' => 'Payout verification failed.'], 422);
        }

        $deliveryLogger->record($txRef, true, $intent->isSuccessful() ? 'fulfilled' : 'processed');

        return response()->json([
            'message' => 'Payout processed.',
            'status' => $intent->status,
        ]);
    }

    private function transactionReference(Request $request): ?string
    {
        foreach ([
            $request->input('merchant_reference'),
            $request->input('tx_ref'),
            $request->input('trx_ref'),
            $request->input('reference'),
            $request->input('chapa_transfer_id'),
            data_get($request->input('data'), 'merchant_reference'),
            data_get($request->input('data'), 'tx_ref'),
            data_get($request->input('data'), 'reference'),
            data_get($request->input('data'), 'chapa_transfer_id'),
        ] as $reference) {
            if (is_string($reference) && filled($reference)) {
                return trim($reference);
            }
        }

        return null;
    }
}
