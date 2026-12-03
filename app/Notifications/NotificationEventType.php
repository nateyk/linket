<?php

namespace App\Notifications;

enum NotificationEventType: string
{
    case KycReviewRequested = 'kyc.review_requested';
    case ProductModerationDecided = 'product.moderation_decided';
}
