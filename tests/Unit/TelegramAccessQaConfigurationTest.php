<?php

namespace Tests\Unit;

use App\TelegramAccess\TelegramAccessQaConfiguration;
use PHPUnit\Framework\TestCase;

class TelegramAccessQaConfigurationTest extends TestCase
{
    public function testProductionAndInvalidCredentialsAreAlwaysDisabled(): void
    {
        $token = '123456789:synthetic_token_for_tests_only';
        foreach (['https://link.et', 'https://linket.agrigebeya.com.evil.test', 'http://linket.agrigebeya.com'] as $origin) {
            $disabled = TelegramAccessQaConfiguration::build($origin, true, ['token' => $token, 'username' => 'SyntheticAccessBot', 'secret' => str_repeat('a', 32)]);
            $this->assertFalse($disabled['commerce_enabled']);
            $this->assertFalse($disabled['public_listing_enabled']);
            $this->assertNull($disabled['bot_token']);
        }
        $this->assertFalse(TelegramAccessQaConfiguration::build(TelegramAccessQaConfiguration::ORIGIN, false, ['token' => $token, 'username' => 'SyntheticAccessBot', 'secret' => str_repeat('a', 32)])['ui_enabled']);
        $this->assertFalse(TelegramAccessQaConfiguration::build(TelegramAccessQaConfiguration::ORIGIN, true, ['token' => $token, 'username' => 'SyntheticAccessBot', 'secret' => 'weak'])['qa_only']);
    }

    public function testOnlyExactOriginWithExplicitFlagAndValidDedicatedCredentialsCanEnableQa(): void
    {
        $qa = TelegramAccessQaConfiguration::build(TelegramAccessQaConfiguration::ORIGIN, true, ['token' => '123456789:synthetic_token_for_tests_only', 'username' => 'SyntheticAccessBot', 'secret' => str_repeat('a', 32)]);
        $this->assertTrue($qa['qa_only']);
        $this->assertTrue($qa['public_listing_enabled']);
        $this->assertTrue($qa['recovery_enabled']);
        $this->assertSame(TelegramAccessQaConfiguration::ORIGIN . '/integrations/telegram-access/webhook', $qa['webhook_url']);
    }
}
