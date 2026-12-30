<?php

namespace Common\Auth\Fortify;

use Common\Core\Bootstrap\BootstrapData;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Session;
use Laravel\Fortify\Contracts\LoginResponse as LoginResponseContract;

class LoginResponse implements LoginResponseContract
{
    public function toResponse($request): JsonResponse
    {
        if ($request->get('password') && settings('single_device_login')) {
            $guard = Auth::guard('web');
            $guard->logoutOtherDevices($request->get('password'));

            // Laravel stores the password hash when logging in. Logging out
            // other devices rehashes the password, so refresh only this
            // session's hash or Sanctum will reject it on the next request.
            $request->session()->put(
                'password_hash_web',
                $guard->hashPasswordForCookie($guard->user()->getAuthPassword()),
            );
        }

        $data = app(BootstrapData::class)->init()->getEncoded();

        return response()->json([
            'bootstrapData' => $data,
            'two_factor' => false,
            'url' => Session::get('url'),
        ]);
    }
}
