<?php

namespace Common\Auth\Controllers;

use App\Models\User;
use Common\API\ExcludeRoutesFromPublicDocs;
use Common\Core\BaseController;
use Illuminate\Auth\Events\Verified;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

#[ExcludeRoutesFromPublicDocs]
class EmailVerificationController extends BaseController
{
    public function validateOtp(Request $request)
    {
        $data = $request->validate(['code' => 'required|string']);

        $user = Auth::user();

        $this->authorize('update', $user);

        if (!$user->emailVerificationOtpIsValid($data['code'])) {
            $msg = __(
                'The security code you entered is invalid or has expired',
            );
            return abort(422, $msg);
        }

        if ($user->markEmailAsVerified()) {
            event(new Verified($user));
        }

        return response()->noContent();
    }

    public function resendVerificationEmail(Request $request)
    {
        $data = $request->validate(['email' => 'required|email']);

        $user = User::query()->where('email', $data['email'])->firstOrFail();

        $this->authorize('update', $user);

        $user->sendEmailVerificationNotification();

        return response()->noContent();
    }
}
