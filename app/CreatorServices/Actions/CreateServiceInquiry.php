<?php

namespace App\CreatorServices\Actions;

use App\CreatorServices\Models\CreatorService;
use App\CreatorServices\Models\ServiceInquiry;
use App\CreatorServices\Notifications\NewServiceInquiryNotification;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use Illuminate\Support\Facades\DB;

class CreateServiceInquiry
{
    public function execute(CreatorService $service, array $data): ServiceInquiry
    {
        return DB::transaction(fn () => $this->createAndNotify($service, $data));
    }

    private function createAndNotify(CreatorService $service, array $data): ServiceInquiry
    {
        $inquiry = $service->inquiries()->create([
            'creator_service_package_id' => $data['package_id'] ?? null,
            'name' => trim((string) $data['name']),
            'email' => trim((string) $data['email']),
            'phone' => isset($data['phone']) && trim((string) $data['phone']) !== ''
                ? trim((string) $data['phone'])
                : null,
            'message' => trim((string) $data['message']),
            // Snapshot the exact question shown to the buyer. Later edits to
            // the service must not rewrite a historical inquiry.
            'question_answers' => collect($data['answers'] ?? [])
                ->map(fn ($answer, $index): array => [
                    'question' => $service->buyer_questions[$index],
                    'answer' => trim((string) ($answer ?? '')),
                ])
                ->filter(fn (array $item): bool => $item['answer'] !== '')
                ->values()
                ->all(),
            'status' => 'new',
        ]);

        if ($service->creator) {
            app(NotificationOutbox::class)->record(NotificationEventType::ServiceInquiryReceived, $inquiry->id, $service->creator->id);
            $service->creator->notify(new NewServiceInquiryNotification($inquiry->id, telegramViaOutbox: true));
        }

        return $inquiry->load(['service', 'package']);
    }
}
