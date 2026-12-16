<?php

namespace Common\Auth\Controllers;

use App\Models\User;
use Common\Auth\Actions\CurrentTermsVersion;
use Common\Auth\Models\Oauth;
use Common\API\ExcludeRoutesFromPublicDocs;
use Exception;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Session;

#[ExcludeRoutesFromPublicDocs]
class SocialAuthController extends Controller
{
    public function __construct(protected Oauth $oauth)
    {
        $this->middleware('auth', [
            'only' => ['connect', 'disconnect'],
        ]);
        $this->middleware('guest', [
            'only' => ['login'],
        ]);
    }

    /**
     * Connect specified social account to currently logged-in user.
     */
    public function connect(string $provider)
    {
        if (!settings("social.$provider.enable")) {
            abort(403);
        }
        return $this->oauth->redirect($provider);
    }

    /**
     * Handles case where user is trying to log in with social account whose email
     * already exists in database. Request password for local account in that case.
     */
    public function connectWithPassword()
    {
        // get data for this social login persisted in session
        $data = $this->oauth->getPersistedData();

        if (!$data) {
            return abort(422, __('There was an issue. Please try again.'));
        }

        if (
            !request()->has('password') ||
            !Auth::validate([
                'email' => $data['profile']->email,
                'password' => request('password'),
            ])
        ) {
            return response()->json(
                [
                    'message' => __('Specified credentials are not valid'),
                    'errors' => [
                        'password' => __('This password is not correct.'),
                    ],
                ],
                422,
            );
        }

        return response()->json($this->oauth->createUserFromOAuthData($data));
    }

    public function retrieveProfile(string $providerName)
    {
        return $this->oauth->retrieveProfileOnly($providerName);
    }

    /**
     * Disconnect specified social account from currently logged-in user.
     */
    public function disconnect(string $provider)
    {
        $this->oauth->disconnect($provider);
        return $this->success();
    }

    /**
     * Login with specified social provider.
     */
    public function login(string $provider)
    {
        if (!settings("social.$provider.enable")) {
            abort(403);
        }

        Session::forget(CurrentTermsVersion::SOCIAL_ACCEPTANCE_SESSION_KEY);
        if (request()->boolean('accept_terms')) {
            Session::put(CurrentTermsVersion::SOCIAL_ACCEPTANCE_SESSION_KEY, [
                'accepted_at' => now()->toISOString(),
                'version' => CurrentTermsVersion::resolve(),
            ]);
        }

        return $this->oauth->loginWith($provider);
    }

    public function loginCallback(string $provider)
    {
        if ($handler = Session::get(Oauth::OAUTH_CALLBACK_HANDLER_KEY)) {
            return app($handler)->execute($provider);
        }

        $externalProfile = null;
        try {
            $externalProfile = $this->oauth->socializeWith(
                $provider,
                request('tokenFromApi'),
                request('secretFromApi'),
            );
        } catch (Exception $e) {
            Log::error($e);
        }

        if (!$externalProfile) {
            return $this->oauth->getErrorResponse(
                __('Could not retrieve social sign in account.'),
            );
        }

        // TODO: use new "OAUTH_CALLBACK_HANDLER_KEY" functionality to handle this, remove "tokenFromApi" stuff from this handler
        if (Session::get(Oauth::RETRIEVE_PROFILE_ONLY_KEY)) {
            Session::forget(Oauth::RETRIEVE_PROFILE_ONLY_KEY);
            return $this->oauth->returnProfileData($externalProfile);
        }

        $termsAcceptance = Session::pull(
            CurrentTermsVersion::SOCIAL_ACCEPTANCE_SESSION_KEY,
        );

        $existingProfile = $this->oauth->getExistingProfile($externalProfile);

        // if user is already logged in, attach returned social account to logged-in user
        if (Auth::check()) {
            return $this->oauth->attachProfileToExistingUser(
                Auth::user(),
                $externalProfile,
                $provider,
            );
        }

        // if we have already created a user for this social account, log user in
        if ($existingProfile?->user) {
            $this->oauth->updateSocialProfileData(
                $existingProfile,
                $provider,
                $externalProfile,
            );
            return $this->oauth->logUserIn($existingProfile->user, $provider);
        }

        // if user is trying to log in with envato and does not have any valid purchases, bail
        if (
            $provider === 'envato' &&
            empty($externalProfile->user['purchases'])
        ) {
            return $this->oauth->getErrorResponse(
                'You do not have any supported purchases.',
            );
        }

        // if registration is disabled, only allow logging in if user has
        // connected social account from their account settings page previously
        if (!Auth::check() && settings('social.requireAccount')) {
            return $this->oauth->getErrorResponse(
                __(
                    "We couldn't find that account. Sign up or try another login method.",
                ),
            );
        }

        // need to request password from user in order to connect accounts
        $user = User::query()->where('email', $externalProfile->email)->first();

        if (!$user) {
            $termsVersion = $termsAcceptance['version'] ?? null;
            if (
                !is_string($termsVersion) ||
                !hash_equals(CurrentTermsVersion::resolve(), $termsVersion) ||
                empty($termsAcceptance['accepted_at'])
            ) {
                return $this->oauth->getErrorResponse(
                    __('Return to sign up, accept the current Terms of Service, and try again.'),
                );
            }
        }

        if ($user?->password) {
            $this->oauth->persistSocialProfileData([
                'service' => $provider,
                'profile' => $externalProfile,
            ]);

            return $this->oauth->getPopupResponse('REQUEST_PASSWORD');
        }

        // if we have email and didn't create an account for this profile yet, do it now
        return $this->oauth->createUserFromOAuthData([
            'profile' => $externalProfile,
            'service' => $provider,
            'terms_accepted_at' => $termsAcceptance['accepted_at'] ?? null,
            'terms_version' => $termsAcceptance['version'] ?? null,
        ]);
    }
}
