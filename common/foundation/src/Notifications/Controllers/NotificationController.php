<?php

namespace Common\Notifications\Controllers;

use Common\Notifications\Resources\NotificationResource;
use Common\API\ExcludeRoutesFromPublicDocs;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

/**
 * @tags Notifications
 */
#[ExcludeRoutesFromPublicDocs]
class NotificationController extends Controller
{
    public function __construct()
    {
        $this->middleware('auth');
    }

    /**
     * List user notifications.
     *
     * @operationId listNotifications
     */
    public function index(Request $request)
    {
        $request->validate([
            'perPage' => 'integer|min:1|max:100',
            'page' => 'integer|min:1',
            'filter' => 'sometimes|in:all,unread',
            'cursor' => 'sometimes|string|max:512',
        ]);

        $query = Auth::user()->notifications()
            ->when($request->input('filter') === 'unread', fn ($query) => $query->whereNull('read_at'))
            ->orderByDesc('id');
        $limit = $request->integer('perPage') ?: 10;
        $pagination = $request->filled('cursor')
            ? $query->cursorPaginate($limit)
            : $query->simplePaginate($limit);

        return NotificationResource::collection($pagination->withQueryString());
    }

    public function unreadCount()
    {
        return response()->json(['unreadCount' => Auth::user()->unreadNotifications()->count()]);
    }

    /**
     * Mark notifications as read.
     *
     * @operationId markNotificationsAsRead
     */
    public function markAsRead(Request $request)
    {
        $data = $request->validate([
            'ids' => 'sometimes|array|min:1|max:100',
            'ids.*' => 'required|string',
            'markAllAsUnread' => 'sometimes|boolean',
        ]);

        if (!isset($data['ids']) && !$request->boolean('markAllAsUnread')) {
            throw ValidationException::withMessages([
                'ids' => __('Select notifications or explicitly mark all as read.'),
            ]);
        }

        Auth::user()
            ->unreadNotifications()
            ->when(
                isset($data['ids']),
                fn($q) => $q->whereIn('id', $data['ids']),
            )
            ->update(['read_at' => now()]);

        $unreadCount = Auth::user()->unreadNotifications()->count();

        return response()->json([
            /** @var int<0, max> */
            'unreadCount' => $unreadCount,
            'date' => now(),
        ]);
    }

    /**
     * Bulk delete notifications.
     *
     * @operationId deleteNotifications
     */
    public function bulkDelete(Request $request)
    {
        $data = $request->validate([
            // Comma-separated list of notification IDs to delete. Maximum of 100 IDs. Non-existing IDs will be ignored.
            'ids' => 'required|string',
        ]);

        $ids = array_slice(explode(',', $data['ids']), 0, 100);

        Auth::user()->notifications()->whereIn('id', $ids)->delete();

        return response()->noContent();
    }
}
