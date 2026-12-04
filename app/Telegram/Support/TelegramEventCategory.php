<?php

namespace App\Telegram\Support;

use App\Notifications\NotificationEventType as Event;

final class TelegramEventCategory
{
    public static function for(Event $event): ?string
    {
        return match ($event) {
            Event::ChapaSaleVerified, Event::ChapaRefundRecorded => TelegramNotificationPreferences::VERIFIED_SALES,
            Event::ServiceInquiryReceived => TelegramNotificationPreferences::SERVICE_INQUIRIES,
            Event::ProductModerationDecided, Event::ProductModerationBatchDecided,
            Event::ProductReviewRequested, Event::ProductAutoPublished => TelegramNotificationPreferences::PRODUCT_MODERATION,
            Event::CreatorDisputeChanged => TelegramNotificationPreferences::PAYMENT_DISPUTES,
            Event::ChapaSubscriptionChanged => TelegramNotificationPreferences::PRO_BILLING,
            Event::KycSubmitted, Event::KycDecided => 'identity_verification',
            Event::PayoutAccountChanged => 'payout_accounts',
            Event::WithdrawalRequested, Event::WithdrawalApproved, Event::WithdrawalPending,
            Event::WithdrawalUncertain, Event::WithdrawalSettled, Event::WithdrawalFailed,
            Event::WithdrawalRejected, Event::WithdrawalCancelled => 'withdrawals',
            Event::CustomerTicketReply => 'support_updates',
            Event::AdminProductReviewRequested => 'admin_product_reviews',
            Event::KycReviewRequested => 'admin_kyc_reviews',
            Event::AdminPayoutAccountReviewRequested => 'admin_payout_reviews',
            Event::AdminWithdrawalRequested, Event::AdminWithdrawalUncertain,
            Event::AdminPaymentDisputeOpened, Event::AdminTransactionMismatch,
            Event::AdminPaymentAttemptMismatch => 'admin_finance_incidents',
            Event::AdminSupportTicketOpened => 'admin_support',
            Event::AdminIncidentOpened, Event::AdminIncidentRecovered => 'admin_operations',
        };
    }
}
