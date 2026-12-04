<?php

namespace App\Notifications;

enum NotificationEventType: string
{
    case ServiceInquiryReceived = 'service.inquiry_received';
    case CreatorDisputeChanged = 'dispute.creator_changed';
    case CustomerTicketReply = 'support.customer_reply';
    case ChapaSubscriptionChanged = 'chapa.subscription_changed';
    case ChapaSaleVerified = 'chapa.sale_verified';
    case ChapaRefundRecorded = 'chapa.refund_recorded';
    case WithdrawalRequested = 'withdrawal.requested';
    case WithdrawalApproved = 'withdrawal.approved';
    case WithdrawalPending = 'withdrawal.pending';
    case WithdrawalUncertain = 'withdrawal.uncertain';
    case WithdrawalSettled = 'withdrawal.settled';
    case WithdrawalFailed = 'withdrawal.failed';
    case WithdrawalRejected = 'withdrawal.rejected';
    case WithdrawalCancelled = 'withdrawal.cancelled';
    case KycReviewRequested = 'kyc.review_requested';
    case KycSubmitted = 'kyc.submitted';
    case KycDecided = 'kyc.decided';
    case PayoutAccountChanged = 'payout_account.changed';
    case ProductModerationDecided = 'product.moderation_decided';
    case ProductModerationBatchDecided = 'product.moderation_batch_decided';
    case ProductReviewRequested = 'product.review_requested';
    case ProductAutoPublished = 'product.auto_published';
}
