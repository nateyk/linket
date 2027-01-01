<?php

namespace App\TelegramAccess\Commands;

use App\TelegramAccess\Bot\TelegramAccessQaWebhookSetup;
use Illuminate\Console\Command;
use Throwable;

final class ConfigureTelegramAccessQaWebhook extends Command
{
    protected $signature = 'telegram-access:configure-qa-webhook';

    protected $description = 'Configure and verify the dedicated isolated-QA Telegram access webhook';

    public function handle(TelegramAccessQaWebhookSetup $setup): int
    {
        try {
            $setup->configure();
            $this->info('Dedicated Telegram QA webhook verified.');

            return self::SUCCESS;
        } catch (Throwable) {
            // Do not print any provider response, bot identity or URL.
            $this->error('Telegram QA webhook configuration could not be verified. Check the QA credentials and isolated merchant.');

            return self::FAILURE;
        }
    }
}
