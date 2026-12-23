<?php

namespace App\Analytics\Controllers;

use App\Analytics\CreatorPublicationConversions;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

final class CreatorConversionConsentController
{
    public function __invoke(Request $request, CreatorPublicationConversions $conversions): Response
    {
        $data = $request->validate([
            'decision' => ['required', 'in:granted,denied'],
            'client_id' => ['required_if:decision,granted', 'nullable', 'string', 'regex:/^\d{1,20}\.\d{1,20}$/'],
        ]);

        if ($data['decision'] === 'granted') {
            abort_unless($request->user(), 401);
            abort_unless($request->cookie('linket_analytics_consent') === 'granted'
                && $request->header('Sec-GPC') !== '1' && $conversions->measurementId(), 422);
        }

        $token = null;
        if ($data['decision'] === 'granted') {
            $token = $conversions->consent($request->user()->id, $data['client_id']);
        } else {
            // A signed-out browser can still withdraw its own encrypted grant.
            $grant = $request->cookie('creator_conversion_grant');
            $grantOwner = is_string($grant) ? DB::table('creator_conversion_consents')
                ->where('grant_hash', hash('sha256', $grant))->value('user_id') : null;
            $owners = array_unique(array_filter([$request->user()?->id, $grantOwner]));
            foreach ($owners as $owner) {
                $conversions->consent((int) $owner, null);
            }
        }

        return response()->noContent()->header('Cache-Control', 'private, no-store')
            ->withCookie($token
                ? cookie('creator_conversion_grant', $token, 259200, '/', null, $request->isSecure(), true, false, 'lax')
                : cookie()->forget('creator_conversion_grant'));
    }
}
