<?php

namespace App\Messaging\Controllers;

use App\Messaging\Services\MessagingService;
use Illuminate\Http\Request;

class MessagingUnreadCountController
{
    public function __invoke(Request $request, MessagingService $messaging): array
    {
        return ['count' => $messaging->unreadCount($request->user())];
    }
}
