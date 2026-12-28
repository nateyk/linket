<?php

namespace Common\Auth\Models;

use Illuminate\Database\Eloquent\Model;

class OtpCode extends Model
{
    const TYPE_EMAIL_VERIFICATION = 'email_verification';
    const TYPE_EMAIL_LOGIN = 'email_login';

    protected $guarded = [];

    protected $casts = [
        'expires_at' => 'datetime',
    ];

    public $timestamps = false;

    public function isExpired(): bool
    {
        return now()->gte($this->expires_at);
    }

    public static function createForEmailVerification(int $userId)
    {
        return static::createForType($userId, static::TYPE_EMAIL_VERIFICATION, 30);
    }

    public static function createForEmailLogin(int $userId): static
    {
        return static::createForType($userId, static::TYPE_EMAIL_LOGIN);
    }

    public static function createForType(
        int $userId,
        string $type,
        int $expiresInMinutes = 10,
    ): static
    {
        self::where('user_id', $userId)->where('type', $type)->delete();

        return static::create([
            'user_id' => $userId,
            'type' => $type,
            'code' => (string) random_int(100000, 999999),
            'expires_at' => now()->addMinutes($expiresInMinutes),
        ]);
    }
}
