<?php

namespace App\Payments\Controllers;

use App\Payments\ChapaGateway;
use App\Payments\SubscriptionPaymentGateway;
use App\Storefront\Services\ChapaV1PayoutMode;
use App\Storefront\Services\ChapaTransferApprovalSecret;
use Common\Settings\Models\Setting;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class AdminSubscriptionGatewayController extends Controller
{
    public function show(): array
    {
        Gate::authorize('admin.access');
        Gate::authorize('update', Setting::class);

        return ['data' => $this->payload()];
    }

    public function update(Request $request): array
    {
        Gate::authorize('admin.access');
        Gate::authorize('update', Setting::class);
        // Keep the historical payout-approval client compatible, but never
        // allow a second merchant or webhook credential writer.
        $data = $request->validate([
            'gateway' => ['prohibited'],
            'public_key' => ['prohibited'],
            'secret_key' => ['prohibited'],
            'webhook_secret' => ['prohibited'],
            'transfer_approval_secret' => ['sometimes', 'nullable', 'string', 'min:16', 'max:255'],
        ]);
        $approvalSecret = (string) ($data['transfer_approval_secret'] ?? '');
        if ($approvalSecret !== '') {
            $this->assertApprovalSecretCanBeSaved($approvalSecret);
            settings()->save([
                ChapaTransferApprovalSecret::settingKey(app(ChapaV1PayoutMode::class)->mode()) => $approvalSecret,
            ]);
        }

        return $this->show();
    }

    private function assertApprovalSecretCanBeSaved(string $approvalSecret): void
    {
        if (trim($approvalSecret) !== $approvalSecret || preg_match('/[\x00-\x1F\x7F]/', $approvalSecret)) {
            throw ValidationException::withMessages([
                'transfer_approval_secret' => __('The transfer approval secret must not contain control characters or surrounding spaces.'),
            ]);
        }
        if (!in_array(app(ChapaV1PayoutMode::class)->mode(), ['test', 'live'], true)) {
            throw ValidationException::withMessages([
                'transfer_approval_secret' => __('Configure a valid Chapa merchant key before saving its approval secret.'),
            ]);
        }
    }

    /** @return array<string, mixed> */
    private function payload(): array
    {
        $profiles = app(\App\Payments\Chapa\ChapaMerchantProfiles::class);
        $publicKey = $profiles->active(\App\Payments\Chapa\ChapaProfileField::PublicKey);
        // Before an explicit TEST/LIVE selection, preserve the legacy settings
        // form's public-key display. Never cross modes once a profile is selected.
        if ($profiles->activeMode() === 'unconfigured') {
            $publicKey = (string) settings()->get('billing.chapa.public_key', '');
        }

        return [
            'gateway' => SubscriptionPaymentGateway::current(),
            'secret_configured' => filled(app(ChapaGateway::class)->platformSecret()),
            'public_key_masked' => is_string($publicKey) && $publicKey !== '' ? $this->mask($publicKey) : null,
            'webhook_secret_configured' => filled(app(ChapaGateway::class)->webhookSecret()),
            'webhook_url' => url('/billing/chapa/webhook'),
        ];
    }

    private function mask(string $key): string
    {
        $visible = substr($key, -4);

        return str_repeat('•', max(4, strlen($key) - 4)).$visible;
    }

}
