<?php

namespace Tests\Feature;

use App\Mail\ReactEmailMailable;
use App\Mail\ReactEmailRenderer;
use App\Models\User;
use App\Payments\Notifications\ChapaRenewalReminder;
use Common\Billing\Subscription;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class ReactEmailRenewalReminderTest extends TestCase
{
    #[Test]
    public function chapa_renewal_reminder_uses_react_email(): void
    {
        $this->app->instance(ReactEmailRenderer::class, new class
        {
            public function render(string $template, array $props): array
            {
                \PHPUnit\Framework\Assert::assertSame('message', $template);
                $lines = implode("\n", $props['lines'] ?? []);
                \PHPUnit\Framework\Assert::assertStringContainsString('7 day(s)', $lines);
                \PHPUnit\Framework\Assert::assertStringContainsString('Pro', $lines);

                return ['html' => '<p>renewal</p>', 'text' => 'renewal'];
            }
        });

        $user = User::factory()->create([
            'name' => 'Creator',
        ]);
        $subscription = new Subscription();
        $notification = new ChapaRenewalReminder($subscription, 7);
        $mailable = $notification->toMail($user);

        $this->assertInstanceOf(ReactEmailMailable::class, $mailable);
        $mailable->assertSeeInHtml('renewal');
        $mailable->assertHasTo($user->email);
    }
}
