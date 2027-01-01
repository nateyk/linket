<?php

namespace App\TelegramAccess;

use App\Payments\Chapa\ChapaMerchantProfiles;
use App\Payments\Chapa\ChapaProfileField;
use App\Telegram\Support\TelegramSettings;
use App\TelegramAccess\Bot\TelegramAccessBotId;
use DomainException;

final class TelegramAccessQaGate
{
    public function assertIsolated(): void
    {
        throw_unless(config('telegram-access.qa_only') && rtrim((string) config('app.url'), '/') === TelegramAccessQaConfiguration::ORIGIN,
            DomainException::class, 'Telegram access test operations require the isolated QA environment.');
    }

    public function assertTestMerchant(): void
    {
        $this->assertIsolated();
        $profiles = app(ChapaMerchantProfiles::class);
        throw_unless($profiles->activeMode() === 'test', DomainException::class, 'Telegram QA requires Chapa TEST mode.');
        throw_unless(ChapaMerchantProfiles::modeForSecret($profiles->active(ChapaProfileField::SecretKey)) === 'test',
            DomainException::class, 'Telegram QA requires a Chapa TEST credential.');
    }

    public function assertDistinctBot(): void
    {
        $this->assertIsolated();
        $accessId = TelegramAccessBotId::configured();
        throw_unless($accessId !== null, DomainException::class, 'Telegram QA access bot is not configured.');
        $notificationToken = (string) TelegramSettings::get('token');
        $notificationId = (int) strstr($notificationToken, ':', true);
        throw_unless($notificationId !== $accessId, DomainException::class, 'Telegram paid access must use a distinct test bot.');
    }
}
