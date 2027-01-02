<?php

namespace Tests\Unit;

use App\TelegramAccess\AccessTerm;
use Carbon\CarbonImmutable;
use PHPUnit\Framework\TestCase;

class TelegramAccessTermTest extends TestCase
{
    public function testFixedTermsUseUtcAndLifetimeHasNoScheduledExpiry(): void
    {
        $start = CarbonImmutable::parse('2026-10-25 01:30:00', 'Europe/London');
        foreach (AccessTerm::cases() as $term) {
            $expiry = $term->expiresFrom($start);
            if ($term === AccessTerm::Lifetime) {
                $this->assertNull($expiry);
            } else {
                $this->assertSame($term->value * 86400, $expiry->timestamp - $start->timestamp);
                $this->assertSame('UTC', $expiry->timezoneName);
            }
        }
        $this->assertNull(AccessTerm::tryFrom(1));
    }
}
