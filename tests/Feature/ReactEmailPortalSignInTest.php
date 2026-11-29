<?php

namespace Tests\Feature;

use App\Mail\ReactEmailMailable;
use App\Mail\ReactEmailRenderer;
use App\Storefront\Jobs\SendDigitalProductOrderRecoveryLink;
use App\Storefront\Models\DigitalProductOrderRecovery;
use App\Storefront\Models\DigitalProductOrderRecoveryDelivery;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class ReactEmailPortalSignInTest extends TestCase
{
    use DatabaseTransactions;

    #[Test]
    public function portal_recovery_email_uses_portal_sign_in_template(): void
    {
        Mail::fake();

        $this->app->instance(ReactEmailRenderer::class, new class
        {
            public function render(string $template, array $props): array
            {
                \PHPUnit\Framework\Assert::assertSame('portal-sign-in', $template);
                \PHPUnit\Framework\Assert::assertSame('482913', $props['otp'] ?? null);
                \PHPUnit\Framework\Assert::assertSame(10, $props['expiresInMinutes'] ?? null);

                return ['html' => '<p>482913</p>', 'text' => '482913'];
            }
        });

        $emailHash = hash('sha256', 'buyer@example.test');
        $recovery = DigitalProductOrderRecovery::query()->create([
            'uuid' => (string) Str::uuid(),
            'email' => 'buyer@example.test',
            'email_hash' => $emailHash,
            'token_hash' => hash('sha256', $emailHash.'.482913.'.Str::uuid()),
            'expires_at' => now()->addMinutes(10),
        ]);
        $delivery = DigitalProductOrderRecoveryDelivery::query()->create([
            'digital_product_order_recovery_id' => $recovery->id,
            'email_hash' => $emailHash,
            'masked_email' => 'b***@example.test',
            'event' => 'otp_email',
            'status' => 'queued',
        ]);

        $job = new SendDigitalProductOrderRecoveryLink($recovery->id, '482913', $delivery->id);
        $job->handle();
        $job->handle();

        $this->assertSame('sent', $delivery->refresh()->status);
        Mail::assertSentCount(1);
        Mail::assertSent(ReactEmailMailable::class, function (ReactEmailMailable $mail) {
            return $mail->hasTo('buyer@example.test')
                && str_contains((string) $mail->subject, 'sign-in code');
        });
    }

    #[Test]
    public function delayed_jobs_skip_superseded_and_expired_codes(): void
    {
        Mail::fake();
        $email = 'delayed-otp@example.test';
        $emailHash = hash('sha256', $email);

        $superseded = DigitalProductOrderRecovery::query()->create([
            'uuid' => (string) Str::uuid(),
            'email' => $email,
            'email_hash' => $emailHash,
            'token_hash' => hash('sha256', $emailHash.'.482913'),
            'expires_at' => now()->addMinutes(10),
        ]);
        $expired = DigitalProductOrderRecovery::query()->create([
            'uuid' => (string) Str::uuid(),
            'email' => $email,
            'email_hash' => $emailHash,
            'token_hash' => hash('sha256', $emailHash.'.482914'),
            'expires_at' => now()->subMinute(),
        ]);

        foreach ([[$superseded, '482913', 'otp_superseded'], [$expired, '482914', 'otp_no_longer_valid']] as [$recovery, $code, $failureCode]) {
            $delivery = $recovery->deliveries()->create([
                'email_hash' => $emailHash,
                'masked_email' => 'd***@example.test',
                'event' => 'otp_email',
                'status' => 'queued',
            ]);

            (new SendDigitalProductOrderRecoveryLink($recovery->id, $code, $delivery->id))->handle();

            $this->assertSame('failed', $delivery->refresh()->status);
            $this->assertSame($failureCode, $delivery->failure_code);
        }

        Mail::assertNothingSent();
    }
}
