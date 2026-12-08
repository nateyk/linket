<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;

final class CreatorSetupPreferenceController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $dismissed = DB::table('users')
            ->where('id', $request->user()->getAuthIdentifier())
            ->whereNotNull('creator_setup_dismissed_at')
            ->exists();

        return response()->json(['dismissed' => $dismissed]);
    }

    public function dismiss(Request $request): JsonResponse
    {
        // This is only a personal dashboard preference, never proof of
        // product approval, payout readiness, or permission to sell.
        DB::table('users')
            ->where('id', $request->user()->getAuthIdentifier())
            ->whereNull('creator_setup_dismissed_at')
            ->update(['creator_setup_dismissed_at' => now()]);

        return response()->json(['dismissed' => true]);
    }
}
