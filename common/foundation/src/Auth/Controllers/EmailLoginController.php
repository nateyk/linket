<?php

namespace Common\Auth\Controllers;

use App\Models\User;
use Common\Auth\Models\OtpCode;
use Common\Auth\Notifications\EmailLoginOtp;
use Common\Core\Bootstrap\BootstrapData;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Session;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class EmailLoginController extends Controller
{
    private const EMAIL_SESSION_KEY = 'auth.email_login.email';
    private const REQUEST_LIMIT = 3;
    private const REQUEST_DECAY_SECONDS = 900;
    private const VERIFY_LIMIT = 5;
    private const VERIFY_DECAY_SECONDS = 600;

    public function requestCode(Request $request): array
    {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:255'],
        ]);
        $email = $this->normalizeEmail($data['email']);

        $request->session()->put(self::EMAIL_SESSION_KEY, $email);
        $key = $this->requestKey($request, $email);

        if (RateLimiter::tooManyAttempts($key, self::REQUEST_LIMIT)) {
            return ['message' => $this->genericMessage()];
        }

        RateLimiter::hit($key, self::REQUEST_DECAY_SECONDS);

        $user = User::query()
            ->whereRaw('LOWER(email) = ?', [$email])
            ->first();

        if ($user && !$user->banned_at) {
            $otp = OtpCode::createForEmailLogin($user->id);
            $user->notify(new EmailLoginOtp($otp->code));
        }

        return ['message' => $this->genericMessage()];
    }

    public function verifyCode(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'code' => ['required', 'digits:6'],
            'remember' => ['sometimes', 'boolean'],
        ]);
        $email = $this->normalizeEmail($data['email']);
        $requestedEmail = (string) $request->session()->get(self::EMAIL_SESSION_KEY);

        if (!$requestedEmail || !hash_equals($requestedEmail, $email)) {
            throw ValidationException::withMessages([
                'code' => __('The sign-in code is invalid or has expired.'),
            ]);
        }

        $attemptKey = $this->verifyKey($request, $email);
        if (RateLimiter::tooManyAttempts($attemptKey, self::VERIFY_LIMIT)) {
            throw ValidationException::withMessages([
                'code' => __('The sign-in code is invalid or has expired.'),
            ]);
        }

        $user = User::query()
            ->whereRaw('LOWER(email) = ?', [$email])
            ->first();

        $valid = false;
        if ($user && !$user->banned_at) {
            $valid = DB::transaction(function () use ($user, $data): bool {
                $otp = OtpCode::query()
                    ->where('user_id', $user->id)
                    ->where('type', OtpCode::TYPE_EMAIL_LOGIN)
                    ->where('code', (string) $data['code'])
                    ->lockForUpdate()
                    ->first();

                if (!$otp || $otp->isExpired()) {
                    return false;
                }

                $otp->delete();

                return true;
            });
        }

        if (!$valid) {
            RateLimiter::hit($attemptKey, self::VERIFY_DECAY_SECONDS);
            throw ValidationException::withMessages([
                'code' => __('The sign-in code is invalid or has expired.'),
            ]);
        }

        RateLimiter::clear($attemptKey);
        $request->session()->forget(self::EMAIL_SESSION_KEY);

        if ($user->two_factor_confirmed_at) {
            $request->session()->put([
                'login.id' => $user->getKey(),
                'login.remember' => (bool) ($data['remember'] ?? true),
            ]);

            return response()->json(['two_factor' => true]);
        }

        Auth::login($user, (bool) ($data['remember'] ?? true));
        $request->session()->regenerate();

        return response()->json([
            'bootstrapData' => app(BootstrapData::class)->init()->getEncoded(),
            'two_factor' => false,
            'url' => Session::get('url'),
        ]);
    }

    private function normalizeEmail(string $email): string
    {
        return Str::lower(trim($email));
    }

    private function genericMessage(): string
    {
        return __('If an account exists for that email, we will send a sign-in code shortly.');
    }

    private function requestKey(Request $request, string $email): string
    {
        return 'auth-email-login:request:'.hash('sha256', $email.'|'.$request->ip());
    }

    private function verifyKey(Request $request, string $email): string
    {
        return 'auth-email-login:verify:'.hash('sha256', $email.'|'.$request->ip());
    }
}
