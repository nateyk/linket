<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Notifications\AdminInbox;
use App\Notifications\NotificationEventType;
use App\Payments\Chapa\ChapaMerchantProfiles;
use App\Payments\Chapa\ChapaProfileMode;
use App\Payments\Chapa\ChapaV2Client;
use App\Payments\Chapa\LinketChapaManager;
use App\Payments\PaymentVerificationException;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Models\StorefrontPaymentAttempt;
use App\Storefront\Notifications\CreatorFinanceNotifications;
use App\Storefront\StorefrontWebhookHandler;
use Illuminate\Http\Client\HttpClientException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class StorefrontPaymentVerificationService
{
    public function __construct(
        private readonly ?LinketChapaManager $chapaManager = null,
        private readonly ?StorefrontWebhookHandler $webhookHandler = null,
    ) {
    }

    public function verifyAndFulfill(string $merchantReference): StorefrontOrder
    {
        $attempt = StorefrontPaymentAttempt::query()
            ->where('merchant_reference', $merchantReference)
            ->firstOrFail();

        $order = $attempt->order;
        if ($order?->status === 'refunded' || ($attempt->isSuccessful() && $order?->isCompleted())) {
            return $order;
        }

        $secret = (string) $this->manager()->platformSecret();
        try {
            $verified = app(ChapaV2Client::class)->verifyPayment($secret, $merchantReference);
        } catch (RequestException $exception) {
            if ($exception->response->status() === 404
                && strcasecmp(trim((string) $exception->response->json('message')), 'Payment not paid yet') === 0) {
                throw new PaymentVerificationException('payment_pending');
            }

            throw $exception;
        }

        $status = strtoupper(trim((string) ($verified['status'] ?? '')));
        $reference = (string) ($verified['merchant_reference'] ?? '');
        $referenceMatches = hash_equals($merchantReference, $reference);
        if ($referenceMatches && in_array($status, ['CANCELLED', 'CANCELED', 'EXPIRED'], true)) {
            return $this->recordExpiry($attempt);
        }

        if ($referenceMatches && in_array($status, ['PENDING', 'FAILED', 'INCOMPLETE'], true)) {
            throw new PaymentVerificationException('payment_pending');
        }

        $amountCents = ChapaV2Client::centsFromMajor((string) ($verified['amount'] ?? '0'));
        $currency = strtoupper((string) ($verified['currency'] ?? ''));
        $matches = $status === 'SUCCESS'
            && $amountCents === (int) $attempt->amount_cents
            && $currency === strtoupper((string) $attempt->currency)
            && $referenceMatches;

        if (!$matches) {
            $this->recordVerificationFailure($attempt, $verified, $status, $amountCents, $currency);
            throw new RuntimeException('Payment verification mismatch: unexpected status, amount, or currency.');
        }

        $mode = ChapaProfileMode::tryFrom(ChapaMerchantProfiles::modeForSecret($secret));

        return DB::transaction(function () use ($attempt, $merchantReference, $verified, $mode): StorefrontOrder {
            $lockedAttempt = StorefrontPaymentAttempt::query()
                ->whereKey($attempt->id)
                ->lockForUpdate()
                ->firstOrFail();

            $order = $lockedAttempt->order()->lockForUpdate()->firstOrFail();
            if ($order->status === 'refunded' || ($lockedAttempt->isSuccessful() && $order->isCompleted())) {
                return $order;
            }

            $this->recordVerificationSuccess($lockedAttempt, [
                ...$verified,
                CreatorFinanceNotifications::MODE_FIELD => $mode?->value,
            ]);
            $buyerEmail = $order->buyer_email ?? (is_string($verified['email'] ?? null) ? $verified['email'] : null);

            $this->handler()->fulfill($order, $buyerEmail, [
                'payment_gateway' => 'chapa',
                'chapa_tx_ref' => $merchantReference,
            ], $mode);

            return $order->fresh();
        }, 3);
    }

    public function cancelPending(StorefrontOrder $order): StorefrontOrder
    {
        if (! $order->isPending()) {
            return $order;
        }

        $attempt = $order->paymentAttempts()->where('merchant_reference', $order->chapa_tx_ref)->firstOrFail();
        abort_unless(filled($attempt->checkout_url), 409);

        try {
            return $this->verifyAndFulfill($attempt->merchant_reference);
        } catch (PaymentVerificationException $exception) {
            if ($exception->reason !== 'payment_pending') {
                throw $exception;
            }
        }

        try {
            app(ChapaV2Client::class)->cancelPayment(
                (string) $this->manager()->platformSecret(),
                $attempt->merchant_reference,
            );
        } catch (HttpClientException|RuntimeException) {
            return $this->verifyAndFulfill($attempt->merchant_reference);
        }

        return $this->recordExpiry($attempt);
    }

    private function recordExpiry(StorefrontPaymentAttempt $attempt): StorefrontOrder
    {
        return DB::transaction(function () use ($attempt): StorefrontOrder {
            $locked = StorefrontPaymentAttempt::query()->lockForUpdate()->findOrFail($attempt->id);
            $order = $locked->order()->lockForUpdate()->firstOrFail();
            if (! $locked->isSuccessful() && ($order->isPending() || $order->isVerifying())) {
                $locked->update([
                    'status' => StorefrontPaymentAttempt::STATUS_EXPIRED,
                    'error_message' => null,
                    'verified_at' => now(),
                ]);
                $order->update(['status' => StorefrontOrder::STATUS_CANCELLED]);
            }

            return $order;
        }, 3);
    }

    /** @param array<string, mixed> $verified */
    private function recordVerificationSuccess(StorefrontPaymentAttempt $attempt, array $verified): void
    {
        $attempt->update([
            'status' => StorefrontPaymentAttempt::STATUS_SUCCESSFUL,
            'chapa_reference' => $verified['chapa_reference'] ?? null,
            'verified_at' => now(),
            'verification_data' => $verified,
            'error_message' => null,
        ]);
        app(AdminInbox::class)->resolve(NotificationEventType::AdminPaymentAttemptMismatch, $attempt->id);
    }

    /** @param array<string, mixed> $verified */
    private function recordVerificationFailure(
        StorefrontPaymentAttempt $attempt,
        array $verified,
        string $status,
        int $amountCents,
        string $currency,
    ): void {
        DB::transaction(function () use ($attempt, $verified, $status, $amountCents, $currency): void {
            // Never clobber a concurrent successful verification / paid attempt.
            $locked = StorefrontPaymentAttempt::query()->lockForUpdate()->findOrFail($attempt->id);
            if ($locked->isSuccessful() || $locked->isExpired()) {
                return;
            }

            $locked->update([
                'status' => StorefrontPaymentAttempt::STATUS_FAILED,
                'verification_data' => $verified,
                'error_message' => "Verification mismatch: status={$status}, amount={$amountCents}, currency={$currency}",
            ]);

            if ($status === 'SUCCESS') {
                app(AdminInbox::class)->record(NotificationEventType::AdminPaymentAttemptMismatch, $locked->id);
            }
        }, 3);
    }

    private function manager(): LinketChapaManager
    {
        return $this->chapaManager ?? app(LinketChapaManager::class);
    }

    private function handler(): StorefrontWebhookHandler
    {
        return $this->webhookHandler ?? app(StorefrontWebhookHandler::class);
    }
}
