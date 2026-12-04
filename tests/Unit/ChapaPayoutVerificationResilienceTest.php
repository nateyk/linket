<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Payments\Chapa\ChapaV1TransferClient;
use App\Payments\Chapa\Exceptions\ChapaTransferRejectedException;
use App\Payments\Chapa\Exceptions\ChapaTransferVerificationException;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\TestWith;
use RuntimeException;
use Tests\TestCase;

final class ChapaPayoutVerificationResilienceTest extends TestCase
{
    #[TestWith([404, 'reference_not_found'])]
    #[TestWith([429, 'rate_limited'])]
    #[TestWith([403, 'credential_or_permission'])]
    #[TestWith([503, 'provider_unavailable'])]
    public function testVerificationFailuresAreClassifiedWithoutLeakingProviderBody(int $status, string $code): void
    {
        Http::fake(['*' => Http::response(['message' => 'private-provider-body'], $status, ['Retry-After' => '1800'])]);
        try {
            (new ChapaV1TransferClient())->verify('CHASECK_TEST-fixture', 'lk-po-retry');
            $this->fail('Verification should fail safely.');
        } catch (ChapaTransferVerificationException $error) {
            $this->assertSame($status, $error->httpStatus);
            $this->assertSame($code, $error->errorCode);
            $this->assertSame(1800, $error->retryAfterSeconds);
            $this->assertStringNotContainsString('private-provider-body', $error->getMessage());
        }
        Http::assertSentCount(1);
    }

    #[TestWith([408])]
    #[TestWith([409])]
    #[TestWith([429])]
    public function testAmbiguousSubmissionIsNotTreatedAsDefinitiveFailure(int $status): void
    {
        Http::fake(['*' => Http::response(['status' => 'failed'], $status)]);
        try {
            (new ChapaV1TransferClient())->create('CHASECK_TEST-fixture', ['reference' => 'lk-po-uncertain']);
            $this->fail('Submission must remain uncertain.');
        } catch (RuntimeException $error) {
            $this->assertNotInstanceOf(ChapaTransferRejectedException::class, $error);
        }
        Http::assertSentCount(1);
    }
}
