<?php

namespace App\Entitlements;

use App\Models\User;
use Common\Files\Tus\TusUploadLock;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use LogicException;
use RuntimeException;
use Throwable;

final class DrainPendingFileDeletions
{
    public function run(int $limit = 100): int
    {
        if (DB::transactionLevel() !== 0) {
            throw new LogicException('Pending file deletions cannot be drained inside an existing transaction.');
        }

        $rows = DB::table('pending_file_deletions')
            ->orderBy('updated_at')
            ->orderBy('id')
            ->limit($limit)
            ->get();
        $resolved = 0;

        foreach ($rows as $row) {
            try {
                $resolved += (int) $this->processSnapshot($row);
            } catch (Throwable $exception) {
                DB::table('pending_file_deletions')
                    ->where('id', $row->id)
                    ->update(['updated_at' => now()]);
                report($exception);
            }
        }

        return $resolved;
    }

    private function processSnapshot(object $row): bool
    {
        $attributes = PendingFileDeletionAttributes::fromJson($row->file_attributes);
        if (
            $attributes->kind === PendingFileDeletionKind::Upload
            && $attributes->upload->strategy === PendingUploadStrategy::Tus
        ) {
            $uploadKey = $attributes->upload->tusUploadKey;
            if (!is_string($uploadKey) || !Str::isUuid($uploadKey)) {
                throw new RuntimeException('A pending resumable upload has an invalid upload key.');
            }

            return app(TusUploadLock::class)->run(
                $uploadKey,
                fn (): bool => $this->processLocked((int) $row->id),
                wait: false,
            ) === true;
        }

        return $this->processLocked((int) $row->id);
    }

    private function processLocked(int $id): bool
    {
        return DB::transaction(function () use ($id): bool {
            $snapshot = DB::table('pending_file_deletions')->where('id', $id)->first();
            if ($snapshot === null) {
                return false;
            }
            if ($snapshot->creator_id !== null) {
                User::query()->whereKey($snapshot->creator_id)->lockForUpdate()->first();
            }

            $pending = DB::table('pending_file_deletions')
                ->where('id', $id)
                ->lockForUpdate()
                ->first();
            if ($pending === null) {
                return false;
            }

            $attributes = PendingFileDeletionAttributes::fromJson($pending->file_attributes);
            $identity = app(PendingFileDeletionIdentityResolver::class)->resolve($pending, $attributes);
            if ($this->hasActiveReservation($identity)) {
                return false;
            }

            if ($this->hasLiveFileClaim($identity)) {
                DB::table('pending_file_deletions')->where('id', $pending->id)->delete();

                return true;
            }

            app(PendingFileDeletionStorage::class)->delete($identity, $attributes);
            DB::table('pending_file_deletions')->where('id', $pending->id)->delete();

            return true;
        }, 3);
    }

    private function hasActiveReservation(PendingFileDeletionIdentity $identity): bool
    {
        return DB::table('creator_private_storage_reservations')
            ->where(function ($query) use ($identity): void {
                $query->where(function ($exact) use ($identity): void {
                    $exact->where('location_fingerprint', $identity->path->fingerprint)
                        ->where('storage_key_hash', $identity->path->storageKeyHash);
                })->orWhere(function ($legacy) use ($identity): void {
                    $legacy->where('backend_id', $identity->path->backendId)
                        ->where('storage_key', $identity->path->storageKey);
                });
            })
            ->exists();
    }

    private function hasLiveFileClaim(PendingFileDeletionIdentity $identity): bool
    {
        return DB::table('file_entries')
            ->where('file_name', $identity->path->storageKey)
            ->where('public', false)
            ->where(function ($query) use ($identity): void {
                $query->where('storage_fingerprint', $identity->path->fingerprint)
                    ->orWhere(function ($unknown) use ($identity): void {
                        $unknown->where('backend_id', $identity->path->backendId)
                            ->whereNull('storage_fingerprint');
                    });
            })
            ->exists();
    }
}
