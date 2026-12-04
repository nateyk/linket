<?php

namespace App\Telegram\Support;

final readonly class TelegramMessageAction
{
    public function __construct(public string $label, public string $path) {}
}
