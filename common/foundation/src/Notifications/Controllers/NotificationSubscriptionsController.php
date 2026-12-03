<?php

namespace Common\Notifications\Controllers;

use App\Models\User;
use Common\API\ExcludeRoutesFromPublicDocs;
use Common\Notifications\NotificationPreferences;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * @tags Notifications
 */
#[ExcludeRoutesFromPublicDocs]
class NotificationSubscriptionsController extends Controller
{
    public function __construct()
    {
        $this->middleware(['auth']);
    }

    /**
     * List notification subscriptions.
     *
     * @operationId listNotificationSubscriptions
     */
    public function index(Request $request)
    {
        $user = $request->user();
        $config = NotificationPreferences::forUser($user);
        $config['user_selections'] = $user->notificationSubscriptions()
            ->whereIn('notif_id', NotificationPreferences::ids($config))
            ->get()
            ->map(function ($subscription) use ($config) {
                $subscription->channels = NotificationPreferences::channels(
                    $subscription->channels ?? [],
                    $config['available_channels'],
                );

                return $subscription;
            });

        return response()->json($config);
    }

    /**
     * Update notification subscriptions.
     *
     * @operationId updateNotificationSubscriptions
     */
    public function update(Request $request)
    {
        $data = $request->validate([
            'selections' => 'present|array|list',
            'selections.*.notif_id' => 'required|string|distinct',
            'selections.*.channels' => 'required|array',
            'selections.*.channels.*' => 'required|boolean:strict',
        ]);

        DB::transaction(function () use ($request, $data): void {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            $config = NotificationPreferences::forUser($user);
            $allowedIds = NotificationPreferences::ids($config);

            foreach ($data['selections'] as $index => $selection) {
                abort_unless(in_array($selection['notif_id'], $allowedIds, true), 403);

                $channels = NotificationPreferences::channels(
                    $selection['channels'],
                    $config['available_channels'],
                );
                if ($channels !== $selection['channels']) {
                    throw ValidationException::withMessages([
                        "selections.{$index}.channels" => __('Choose a supported notification channel.'),
                    ]);
                }

                $subscription = $user->notificationSubscriptions()
                    ->firstOrNew(['notif_id' => $selection['notif_id']]);
                $subscription->channels = array_replace(
                    NotificationPreferences::channels($subscription->channels ?? [], $config['available_channels']),
                    $channels,
                );
                $subscription->save();
            }
        });

        return response()->noContent();
    }
}
