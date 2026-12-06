<?php

declare(strict_types=1);

namespace App\Payments\Chapa;

use App\Payments\ChapaGateway;
use App\Payments\ChapaPaymentFulfillment;
use App\Payments\Models\PaymentTransaction;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\DB;
use Throwable;

final class SubscriptionCheckoutRecovery
{
    public function refresh(PaymentTransaction $transaction): string
    {
        try {
            $gateway = app(ChapaGateway::class);
            $verification = $gateway->verify($transaction);
            $data = $gateway->verifiedData($verification);
            $status = strtolower((string) ($data['status'] ?? ''));
            if (!hash_equals($transaction->tx_ref, (string) ($data['tx_ref'] ?? ''))) {
                return 'unknown';
            }
            if ($status === 'success') {
                app(ChapaPaymentFulfillment::class)->fulfill($transaction, $verification);
                return 'paid';
            }
            if (in_array($status, ['cancelled', 'expired'], true)) {
                return $this->close($transaction);
            }
            return match ($status) {
                'pending' => 'unpaid',
                'failed', 'incomplete' => 'retryable',
                default => 'unknown',
            };
        } catch (RequestException $e) {
            // Chapa v1 documents this specific 404 for an unpaid checkout.
            // A generic missing reference, wrong key or outage is not evidence.
            return $e->response->status() === 404
                && strtolower(trim((string) $e->response->json('message'))) === 'payment not paid yet'
                ? 'unpaid' : 'unknown';
        } catch (Throwable $e) {
            // Leave the payment untouched when provider evidence is unavailable.
            return 'unknown';
        }
    }

    public function cancelUnpaid(PaymentTransaction $transaction): string
    {
        try {
            app(ChapaV2Client::class)->cancelPayment(
                app(ChapaGateway::class)->platformSecret(), $transaction->tx_ref,
            );
        } catch (Throwable $e) {
            // A payment may have completed while cancellation was requested.
            // Reverify rather than unlocking checkout based on a failed request.
            return $this->refresh($transaction);
        }

        return $this->close($transaction);
    }

    private function close(PaymentTransaction $transaction): string
    {
        return DB::transaction(function () use ($transaction): string {
            $locked = PaymentTransaction::query()->lockForUpdate()->findOrFail($transaction->id);
            if ($locked->status === 'paid') {
                return 'paid';
            }
            if ($locked->status === 'pending') {
                $locked->update([
                    'status' => 'failed',
                    'verification_data' => [
                        ...($locked->verification_data ?? []),
                        'failure_reason' => 'checkout_cancelled_or_expired',
                    ],
                ]);
            }
            return 'closed';
        }, 3);
    }
}
