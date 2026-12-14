import {UpgradeButton} from '@app/dashboard/layout/sidenav/upgrade-button';
import {useUsage} from '@app/dashboard/use-usage';
import {GetUsage200Data} from '@app/gen/schemas/get-usage200-data';
import {useAuth} from '@common/auth/use-auth';
import {useShouldShowUpgradeMessage} from '@common/billing/upgrade/no-permission-button';
import {Badge} from '@shadcn/badge/badge';
import {Meter, MeterLabel} from '@shadcn/meter/meter';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {FormattedNumber} from '@ui/i18n/formatted-number';
import {Trans} from '@ui/i18n/trans';
import {Skeleton} from '@ui/skeleton/skeleton';
import {prettyBytes} from '@ui/utils/files/pretty-bytes';
import {ReactElement, ReactNode} from 'react';

type UsageCount = {used: number; total: number | null};
type UsageGridData = GetUsage200Data & {
  courses?: UsageCount;
  draft_products?: UsageCount;
};
type UsageKey =
  | 'digital_products'
  | 'courses'
  | 'draft_products'
  | 'free_products'
  | 'paid_products'
  | 'storage'
  | 'storefronts'
  | 'tracked_events'
  | 'workspaces';
type UsageLabel = {
  label: ReactNode;
  tone: string;
  formatValue?: (value: number) => string | number | ReactElement;
};

const usageKeys: UsageKey[] = [
  'digital_products',
  'courses',
  'draft_products',
  'free_products',
  'paid_products',
  'storage',
  'storefronts',
  'tracked_events',
  'workspaces',
];

const usageLabels: Record<UsageKey, UsageLabel> = {
  digital_products: {
    label: <Trans message="Published digital items" />,
    tone: 'var(--color-primary)',
  },
  courses: {
    label: <Trans message="Published courses" />,
    tone: 'var(--color-positive)',
  },
  draft_products: {
    label: <Trans message="Draft items" />,
    tone: 'var(--color-muted-foreground)',
  },
  free_products: {
    label: <Trans message="Free products" />,
    tone: 'var(--color-primary)',
  },
  paid_products: {
    label: <Trans message="Paid products" />,
    tone: 'var(--color-positive)',
  },
  storage: {
    label: <Trans message="Private storage" />,
    tone: 'var(--color-warning)',
    formatValue: value => prettyBytes(value),
  },
  storefronts: {
    label: <Trans message="Storefronts" />,
    tone: 'color-mix(in oklch, var(--color-primary) 55%, var(--color-destructive))',
  },
  tracked_events: {
    label: <Trans message="Tracked events" />,
    tone: 'var(--color-muted-foreground)',
  },
  workspaces: {
    label: <Trans message="Workspaces" />,
    tone: 'var(--color-destructive)',
  },
} as const;

export function UsageDialogContent() {
  const shouldShowUpgradeMessage = useShouldShowUpgradeMessage();

  return (
    <div className="flex flex-col gap-4">
      <UsageGrid />
      <SubscriptionSchedule />
      {shouldShowUpgradeMessage ? (
        <UpgradeButton
          variant="default"
          color="primary"
          className="w-full"
          size="sm"
        >
          <Trans message="Upgrade now" />
        </UpgradeButton>
      ) : null}
    </div>
  );
}

export function SubscriptionSchedule() {
  const {user} = useAuth();
  const subscription = user?.subscription;

  if (!user) {
    return (
      <p className="text-xs text-muted-foreground">
        <Trans message="Subscription schedule unavailable" />
      </p>
    );
  }

  if (!subscription) {
    return (
      <p className="text-xs text-muted-foreground">
        <Trans message="No scheduled renewal or expiry" />
      </p>
    );
  }

  if (subscription.ends_at) {
    const expiresAt = Date.parse(subscription.ends_at);
    if (Number.isNaN(expiresAt)) {
      return (
        <p className="text-xs text-muted-foreground">
          <Trans message="Expiry date unavailable" />
        </p>
      );
    }

    return (
      <p className="text-xs text-muted-foreground">
        {expiresAt <= Date.now() ? (
          <Trans
            message="Access expired :date"
            values={{date: <FormattedDate date={subscription.ends_at} />}}
          />
        ) : (
          <Trans
            message="Access ends :date"
            values={{date: <FormattedDate date={subscription.ends_at} />}}
          />
        )}
      </p>
    );
  }

  if (subscription.renews_at) {
    if (Number.isNaN(Date.parse(subscription.renews_at))) {
      return (
        <p className="text-xs text-muted-foreground">
          <Trans message="Renewal date unavailable" />
        </p>
      );
    }

    return (
      <p className="text-xs text-muted-foreground">
        <Trans
          message="Renews :date"
          values={{date: <FormattedDate date={subscription.renews_at} />}}
        />
      </p>
    );
  }

  return (
    <p className="text-xs text-muted-foreground">
      <Trans message="Renewal date unavailable" />
    </p>
  );
}

export function UsageGrid({excludeWorkspaces = false}: {excludeWorkspaces?: boolean} = {}) {
  const query = useUsage();
  const usageData: UsageGridData | undefined = query.data?.data;
  const rows = usageKeys
    .filter(key => !excludeWorkspaces || key !== 'workspaces')
    .map(key => {
      const usage = usageData?.[key];
      const label = usageLabels[key];
      const percentage = usage ? getUsagePercentage(usage.used, usage.total) : 0;
      const atLimit = !!usage && usage.total !== null && usage.used >= usage.total;

      return {key, label, usage, percentage, atLimit};
    });
  const limited = rows.filter(row => row.usage && row.usage.total !== null);
  const atLimitCount = limited.filter(row => row.atLimit).length;
  const weightSum = limited.reduce(
    (sum, row) => sum + Math.max(row.percentage, 4),
    0,
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium">
            <Trans message="Limits" />
          </p>
          {atLimitCount > 0 ? (
            <Badge variant="destructive">
              <Trans
                message="[one :count limit reached|other :count limits reached]"
                values={{count: atLimitCount}}
              />
            </Badge>
          ) : null}
        </div>
        {limited.length > 0 ? (
          <div className="flex h-1.5 gap-0.5" aria-hidden="true">
            {limited.map(row => (
              <div
                key={row.key}
                className="h-1.5 min-w-1 rounded-full"
                style={{
                  width: `${(Math.max(row.percentage, 4) / weightSum) * 100}%`,
                  backgroundColor: row.label.tone,
                }}
              />
            ))}
          </div>
        ) : null}
      </div>
      <ul className="flex flex-col gap-2" role="list">
        {rows.map(row =>
          row.usage ? (
            <li key={row.key}>
              <GridItem
                label={row.label}
                usage={row.usage}
                percentage={row.percentage}
              />
            </li>
          ) : query.isPending ? (
            <li key={row.key}>
              <SkeletonGridItem label={row.label} />
            </li>
          ) : (
            <li key={row.key}>
              <UnavailableGridItem label={row.label} />
            </li>
          ),
        )}
      </ul>
    </div>
  );
}

type GridItemProps = {
  label: UsageLabel;
  usage: UsageCount;
  percentage: number;
};

function GridItem({label, usage, percentage}: GridItemProps) {
  const unlimited = usage.total === null;
  const formattedUsed = label.formatValue ? (
    label.formatValue(usage.used)
  ) : (
    <FormattedNumber value={usage.used} notation="compact" />
  );

  const meterValue = unlimited ? (
    <Trans message=":used used · Unlimited" values={{used: formattedUsed}} />
  ) : (
    <Trans
      message=":used of :total"
      values={{
        used: formattedUsed,
        total: label.formatValue ? (
          label.formatValue(usage.total as number)
        ) : usage.total !== null ? (
          <FormattedNumber value={usage.total} notation="compact" />
        ) : null,
      }}
    />
  );

  return (
    <Meter
      value={percentage}
      className="grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-xs font-normal"
    >
      <span
        aria-hidden="true"
        className="size-2.5 rounded-full"
        style={{backgroundColor: label.tone}}
      />
      <MeterLabel className="font-normal">{label.label}</MeterLabel>
      <span className="text-muted-foreground">{meterValue}</span>
    </Meter>
  );
}

function getUsagePercentage(used: number, total: number | null): number {
  if (total === null || total <= 0) {
    return total === 0 && used > 0 ? 100 : 0;
  }

  return Math.min(Math.max((used / total) * 100, 0), 100);
}

function SkeletonGridItem({label}: {label: UsageLabel}) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-xs">
      <span aria-hidden="true" className="size-2.5 rounded-full bg-muted" />
      <span>{label.label}</span>
      <Skeleton className="h-3 w-16" />
    </div>
  );
}

function UnavailableGridItem({label}: {label: UsageLabel}) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-xs">
      <span aria-hidden="true" className="size-2.5 rounded-full bg-muted" />
      <span>{label.label}</span>
      <span className="text-muted-foreground">
        <Trans message="Usage unavailable" />
      </span>
    </div>
  );
}
