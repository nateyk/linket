<?php

namespace App\Kyc;

use App\Kyc\Models\KycVerification;
use App\Kyc\Notifications\KycStatusChanged;
use App\Models\User;
use App\Notifications\AdminInbox;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class KycVerificationService
{
    private const DISK = 'local';

    private const DOCUMENT_KEYS = [
        KycVerification::DOCUMENT_TYPE_NATIONAL_ID => ['front_of_id', 'back_of_id'],
        KycVerification::DOCUMENT_TYPE_PASSPORT => ['passport'],
    ];

    public function __construct(private readonly NotificationOutbox $outbox) {}

    public function submit(User $user, array $data): KycVerification
    {
        $this->assertSubmittable($user);
        $this->validateSubmission($data);

        $documentType = $data['document_type'];
        $documents = [];
        try {
            foreach (self::DOCUMENT_KEYS[$documentType] as $key) {
                $documents[$key] = $this->storeDocument($user, $data["{$key}_file"]);
            }
            if (settings('kyc.selfie_verification', true)) {
                $documents['selfie'] = $this->storeDocument($user, $data['selfie_file']);
            }

            return DB::transaction(function () use ($user, $documentType, $documents, $data): KycVerification {
                $creator = User::query()->lockForUpdate()->findOrFail($user->id);
                $this->assertSubmittable($creator);

                $verification = KycVerification::create([
                    'user_id' => $creator->id,
                    'document_type' => $documentType,
                    'document_number' => trim($data['document_number']),
                    'documents' => $documents,
                    'status' => KycVerification::STATUS_PENDING,
                ]);

                $creator->kyc_status = KycVerification::STATUS_PENDING;
                $creator->save();

                $this->outbox->record(NotificationEventType::KycSubmitted, $verification->id, $creator->id);

                app(AdminInbox::class)->record(NotificationEventType::KycReviewRequested, $verification->id);

                return $verification;
            }, 3);
        } catch (\Throwable $exception) {
            Storage::disk(self::DISK)->delete(array_values($documents));
            throw $exception;
        }
    }

    public function approve(KycVerification $kycVerification, User $reviewer): KycVerification
    {
        return $this->decide($kycVerification, $reviewer, KycVerification::STATUS_APPROVED, null);
    }

    public function reject(
        KycVerification $kycVerification,
        User $reviewer,
        string $reason,
    ): KycVerification {
        return $this->decide($kycVerification, $reviewer, KycVerification::STATUS_REJECTED, $reason);
    }

    private function decide(
        KycVerification $reference,
        User $reviewer,
        string $status,
        ?string $reason,
    ): KycVerification {
        return DB::transaction(function () use ($reference, $reviewer, $status, $reason): KycVerification {
            $creator = User::query()->lockForUpdate()->findOrFail($reference->user_id);
            $verification = $creator->kycVerifications()->lockForUpdate()->findOrFail($reference->id);
            $this->assertPending($verification);
            abort_unless(
                $creator->kyc_status === KycVerification::STATUS_PENDING &&
                $this->isCurrentVerification($creator, $verification),
                409,
                __('This verification is no longer the current request. Refresh and review the account.'),
            );

            $verification->update([
                'status' => $status,
                'reviewed_by' => $reviewer->id,
                'reviewed_at' => now(),
                'rejection_reason' => $reason,
            ]);

            $creator->kyc_status = $status;
            $creator->save();

            $this->outbox->record(NotificationEventType::KycDecided, $verification->id, $creator->id);
            app(AdminInbox::class)->resolve(NotificationEventType::KycReviewRequested, $verification->id);
            DB::afterCommit(fn () => $this->sendDecisionEmail($creator, $verification->id, $status, $reason));

            return $verification;
        }, 3);
    }

    /**
     * Discard an unapproved submission without stranding its creator or
     * erasing the evidence behind an approved identity.
     */
    public function delete(KycVerification $reference): void
    {
        DB::transaction(function () use ($reference): void {
            $creator = User::query()->lockForUpdate()->findOrFail($reference->user_id);
            $verification = $creator->kycVerifications()->lockForUpdate()->findOrFail($reference->id);

            abort_if($verification->isApproved(), 409, __('Approved verification evidence cannot be deleted.'));

            if ($this->isCurrentVerification($creator, $verification)) {
                $this->restoreStatusAfterDeletion($creator, $verification);
            }

            app(AdminInbox::class)->resolve(NotificationEventType::KycReviewRequested, $verification->id);
            $verification->delete();
        }, 3);
    }

    private function isCurrentVerification(User $creator, KycVerification $verification): bool
    {
        $latestId = $creator->kycVerifications()->latest('id')->lockForUpdate()->value('id');

        return (int) $latestId === $verification->id;
    }

    private function restoreStatusAfterDeletion(User $creator, KycVerification $verification): void
    {
        // An inconsistent current record must not silently change approval
        // or re-open an older pending submission.
        abort_unless($creator->kyc_status === $verification->status, 409, __('Verification status is inconsistent. Refresh and review the account.'));

        $previous = $creator->kycVerifications()
            ->where('id', '<', $verification->id)
            ->latest('id')->lockForUpdate()->value('status');

        abort_unless($previous === null || $previous === KycVerification::STATUS_REJECTED, 409, __('An earlier verification requires review before deletion.'));

        $creator->kyc_status = $previous;
        $creator->save();
    }

    private function sendDecisionEmail(User $creator, int $verificationId, string $status, ?string $reason): void
    {
        try {
            $creator->notify(new KycStatusChanged($status, $reason));
        } catch (\Throwable $exception) {
            Log::warning('KYC decision email failed.', [
                'verification_id' => $verificationId,
                'exception_type' => $exception::class,
            ]);
        }
    }

    public function documentPath(KycVerification $kycVerification, string $key): ?string
    {
        $path = Arr::get((array) $kycVerification->documents, $key);

        return is_string($path) && dirname($path) === "kyc/docs/{$kycVerification->user_id}" ? $path : null;
    }

    public function deleteDocumentFiles(KycVerification $kycVerification): void
    {
        foreach ((array) $kycVerification->documents as $path) {
            if (is_string($path) && dirname($path) === "kyc/docs/{$kycVerification->user_id}") {
                Storage::disk(self::DISK)->delete($path);
            }
        }
    }

    private function validateSubmission(array $data): void
    {
        $documentType = $data['document_type'] ?? null;
        $fileKeys = $documentType === KycVerification::DOCUMENT_TYPE_PASSPORT
            ? ['passport_file']
            : ['front_of_id_file', 'back_of_id_file'];

        if (settings('kyc.selfie_verification', true)) {
            $fileKeys[] = 'selfie_file';
        }

        $rules = [
            'document_type' => [
                'required',
                'string',
                'in:' . KycVerification::DOCUMENT_TYPE_NATIONAL_ID . ',' . KycVerification::DOCUMENT_TYPE_PASSPORT,
            ],
            'document_number' => ['required', 'string', 'max:64'],
            ...array_fill_keys($fileKeys, ['required', 'image', 'mimes:jpeg,jpg,png', 'max:4096']),
        ];

        $validator = validator($data, $rules);
        if ($validator->fails()) {
            throw ValidationException::withMessages($validator->errors()->messages());
        }
    }

    private function storeDocument(User $user, UploadedFile $file): string
    {
        $extension = $file->getClientOriginalExtension() ?: 'jpg';
        $fileName = \Illuminate\Support\Str::random(20) . '.' . $extension;
        $directory = "kyc/docs/{$user->id}";
        Storage::disk(self::DISK)->putFileAs($directory, $file, $fileName);
        return "$directory/$fileName";
    }

    private function assertPending(KycVerification $kycVerification): void
    {
        if (!$kycVerification->isPending()) {
            throw ValidationException::withMessages([
                'status' => __('This verification request can no longer be changed.'),
            ]);
        }
    }

    private function assertSubmittable(User $user): void
    {
        if ($user->isKycVerified() || $user->isKycPending()) {
            throw ValidationException::withMessages([
                'status' => __('You already have a verification request being processed.'),
            ]);
        }
    }
}
