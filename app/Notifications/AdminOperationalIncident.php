<?php

namespace App\Notifications;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

final class AdminOperationalIncident extends Model
{
    public $timestamps = false;

    protected $table = 'admin_notification_incidents';

    protected $guarded = ['id'];

    public static function recordSignal(AdminOperationalSignal $signal, bool $degraded): void
    {
        DB::transaction(function () use ($signal, $degraded): void {
            if ($degraded) {
                $incident = self::query()->createOrFirst(
                    ['active_key' => $signal->value],
                    ['kind' => $signal->value, 'opened_at' => now()],
                );
                if ($incident->wasRecentlyCreated) {
                    app(AdminInbox::class)->record(NotificationEventType::AdminIncidentOpened, $incident->id);
                }

                return;
            }

            $incident = self::query()->where('active_key', $signal->value)->lockForUpdate()->first();
            if (!$incident) {
                return;
            }

            $incident->update(['active_key' => null, 'resolved_at' => now()]);
            app(AdminInbox::class)->resolve(NotificationEventType::AdminIncidentOpened, $incident->id);
            app(AdminInbox::class)->record(NotificationEventType::AdminIncidentRecovered, $incident->id);
        }, 3);
    }

    public static function notification(int $id, bool $recovered): ?AdminActionNotification
    {
        $incident = self::query()->lockForUpdate()->find($id);
        if (!$incident || $recovered !== ($incident->resolved_at !== null)) {
            return null;
        }

        $signal = AdminOperationalSignal::from($incident->kind);
        $message = $recovered
            ? __('Incident cleared: :signal.', ['signal' => $signal->label()])
            : __('Operational alert: :signal.', ['signal' => $signal->label()]);

        return new AdminActionNotification($message, $signal->action(), __('View health details'), !$recovered);
    }
}
