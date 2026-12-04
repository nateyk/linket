<?php

namespace App\Notifications;

enum NotificationEventType: string
{
    case KycReviewRequested = 'kyc.review_requested';
    case ProductModerationDecided = 'product.moderation_decided';
    case ProductModerationBatchDecided = 'product.moderation_batch_decided';
    case ProductReviewRequested = 'product.review_requested';
    case ProductAutoPublished = 'product.auto_published';
}
