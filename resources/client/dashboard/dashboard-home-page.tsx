import {dashboardReadQueryOptions} from '@app/dashboard/shared/dashboard-read-query-options';
import {trackedEventsReportOptions} from '@app/dashboard/reports/tracked-events-queries';
import {CreatorSetupChecklist} from './creator-setup-checklist';
import type {GenerateTrackedEventsReport200Data} from '@app/gen/schemas/generate-tracked-events-report200-data';
import {ReportDateSelector} from '@common/admin/analytics/report-date-selector';
import {apiClient} from '@common/http/query-client';
import {useWorkspaceStore} from '@common/workspace/workspace-store';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Avatar} from '@shadcn/avatar/avatar';
import {Badge} from '@shadcn/badge/badge';
import {Button, LinkButton} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Chart} from '@shadcn/chart/chart';
import {formatMoney, getSiteCurrency} from '@ui/i18n/format-money';
import {
  generateTimeChartLabel,
  generateTimeChartTooltip,
} from '@shadcn/chart/chart-utils';
import {Empty} from '@shadcn/empty/empty';
import {Progress} from '@shadcn/progress/progress';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {Table} from '@shadcn/table/table';
import {useQuery} from '@tanstack/react-query';
import {DateRangeValue} from '@ui/forms/input-field/date/date-range-picker/date-range-value';
import {DateRangePresets} from '@ui/forms/input-field/date/date-range-picker/dialog/date-range-presets';
import {FormattedCurrency} from '@ui/i18n/formatted-currency';
import {FormattedNumber} from '@ui/i18n/formatted-number';
import {FormattedRelativeTime} from '@ui/i18n/formatted-relative-time';
import {useSelectedLocale} from '@ui/i18n/selected-locale';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {
  ChartNoAxesCombinedIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CircleDollarSignIcon,
  LandmarkIcon,
  Link2Icon,
  MapPinIcon,
  PackageCheckIcon,
  ReceiptTextIcon,
  type LucideIcon,
} from 'lucide-react';
import {ReactNode, useCallback, useRef, useState} from 'react';
import {Area, AreaChart, CartesianGrid, XAxis, YAxis} from 'recharts';
import {Link} from 'react-router';

type SalesSummary = {
  net_sales_cents: number;
  paid_orders_count: number;
  items_sold_count: number;
  average_order_cents: number;
  currency: string;
};

type SalesResponse = {
  summary: SalesSummary;
  data: {data: DashboardOrder[]};
  sales_trend: {date: string; amount_cents: number}[];
};

type DashboardOrder = {
  uuid: string;
  status: string;
  gross_amount_cents: number;
  currency: string;
  buyer_name?: string | null;
  buyer_email?: string | null;
  created_at?: string;
  paid_at?: string;
  product?: {title: string; cover_url?: string | null} | null;
};

export function Component() {
  const [dateRange, setDateRange] = useState<DateRangeValue>(() =>
    DateRangePresets[2]!.getRangeValue(),
  );

  const title = <Trans message="Overview" />;

  return (
    <>
      <StaticPageTitle>{title}</StaticPageTitle>
      <DashboardLayout.MainSection>
        <DashboardLayout.SectionHeader>
          <DashboardLayout.SidebarToggle />
          <DashboardLayout.SectionTitle render={<h1 />}>{title}</DashboardLayout.SectionTitle>
        </DashboardLayout.SectionHeader>
        <DashboardLayout.SectionContent className="overflow-y-auto">
          <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-5 py-4">
            <StatCards dateRange={dateRange} />
            <CreatorSetupChecklist />
            <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-12">
              <RecentOrders dateRange={dateRange} />
              <TopReferrers dateRange={dateRange} />
              <SalesTrend
                dateRange={dateRange}
                onDateRangeChange={setDateRange}
              />
              <EngagementTrend
                dateRange={dateRange}
                onDateRangeChange={setDateRange}
              />
              <TopLocations dateRange={dateRange} />
            </div>
          </div>
        </DashboardLayout.SectionContent>
      </DashboardLayout.MainSection>
    </>
  );
}

function formatSalesTrendDate(
  locale: string,
  value: string,
  withYear = false,
): string {
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    ...(withYear ? {year: 'numeric'} : {}),
    timeZone: 'UTC',
  }).format(parsed);
}

function buildSalesTrendSeries(
  points: {date: string; amount_cents: number}[],
  dateRange: DateRangeValue,
): {date: string; amount_cents: number}[] {
  if (!points.length) {
    return [];
  }

  const startStr = dateRange.start.toString().slice(0, 10);
  const endStr = dateRange.end.toString().slice(0, 10);
  const start = new Date(`${startStr}T00:00:00Z`);
  const end = new Date(`${endStr}T00:00:00Z`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return points;
  }

  const dayCount = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  if (dayCount > 45) {
    return points;
  }

  const byDate = new Map(points.map(point => [point.date, point.amount_cents]));
  const filled: {date: string; amount_cents: number}[] = [];
  for (let offset = 0; offset < dayCount; offset += 1) {
    const day = new Date(start.getTime() + offset * 86_400_000);
    const iso = day.toISOString().slice(0, 10);
    filled.push({date: iso, amount_cents: byDate.get(iso) ?? 0});
  }

  return filled;
}

function SalesTrend({
  dateRange,
  onDateRangeChange,
}: {
  dateRange: DateRangeValue;
  onDateRangeChange: (dateRange: DateRangeValue) => void;
}) {
  const {localeCode} = useSelectedLocale();
  const {data, isLoading, isError, refetch, isFetching} = useDashboardSales(dateRange);
  const currency = data?.summary?.currency ?? getSiteCurrency() ?? 'ETB';
  const trendData = buildSalesTrendSeries(data?.sales_trend ?? [], dateRange);

  return (
    <Card size="sm" className="min-w-0 lg:col-span-12">
      <Card.Header className="max-sm:flex max-sm:flex-col max-sm:items-stretch">
        <Card.Title>
          <Trans message="Sales trend" />
        </Card.Title>
        <Card.Description>
          <Trans message="Gross revenue from completed orders in the selected period" />
        </Card.Description>
        <Card.Action className="max-sm:mt-2 max-sm:w-full max-sm:[&>button]:w-full">
          <ReportDateSelector
            value={dateRange}
            onChange={onDateRangeChange}
            compactOnMobile
          />
        </Card.Action>
      </Card.Header>
      <Card.Content className="relative h-64 min-w-0">
        {isLoading ? (
          <Skeleton className="h-64 w-full rounded-card-sm" />
        ) : isError ? (
          <SalesErrorState onRetry={refetch} isRetrying={isFetching} />
        ) : !trendData.length ? (
          <OverviewEmptyState
            icon={CircleDollarSignIcon}
            title={<Trans message="No completed sales in this period" />}
            description={<Trans message="Completed sales will appear here." />}
          />
        ) : (
          <Chart.Container className="h-64 w-full">
            <AreaChart data={trendData} margin={{left: 0, right: 8, top: 8}}>
              <defs>
                <linearGradient id="fillSalesTrend" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={10}
                minTickGap={32}
                interval="preserveStartEnd"
                tickFormatter={value => formatSalesTrendDate(localeCode, String(value))}
              />
              <YAxis dataKey="amount_cents" domain={[0, 'dataMax']} hide />
              <Chart.Tooltip
                content={
                  <Chart.TooltipContent
                    itemName={<Trans message="Gross revenue" />}
                    labelFormatter={value =>
                      formatSalesTrendDate(localeCode, String(value ?? ''), true)
                    }
                    valueFormatter={value => formatMoney(Number(value ?? 0), currency)}
                  />
                }
              />
              <Area
                type="monotone"
                dataKey="amount_cents"
                fill="url(#fillSalesTrend)"
                stroke="var(--chart-1)"
                strokeWidth={2}
                dot={false}
                activeDot={{r: 4}}
              />
            </AreaChart>
          </Chart.Container>
        )}
      </Card.Content>
    </Card>
  );
}

function StatCards({dateRange}: {dateRange: DateRangeValue}) {
  const {
    data: salesData,
    isLoading: salesLoading,
    isError: salesError,
  } = useDashboardSales(dateRange);

  const summary = salesData?.summary;
  const currency = summary?.currency ?? getSiteCurrency();
  // Missing API totals are unknown, not zero. Preserve loading and error states.
  const metricValue = (value: number | undefined): number | null | undefined => {
    if (salesLoading) return null;
    if (salesError) return undefined;
    return value;
  };

  const cards: Array<{
    key: string;
    label: ReactNode;
    value: number | null | undefined;
    icon: LucideIcon;
    format: 'currency' | 'number';
    tone: string;
  }> = [
    {
      key: 'sales',
      label: <Trans message="Sales" />,
      value: metricValue(summary?.net_sales_cents),
      icon: LandmarkIcon,
      format: 'currency',
      tone: 'bg-muted text-primary',
    },
    {
      key: 'orders',
      label: <Trans message="Orders" />,
      value: metricValue(summary?.paid_orders_count),
      icon: ReceiptTextIcon,
      format: 'number',
      tone: 'bg-positive/10 text-positive',
    },
    {
      key: 'items-sold',
      label: <Trans message="Items sold" />,
      value: metricValue(summary?.items_sold_count),
      icon: PackageCheckIcon,
      format: 'number',
      tone: 'bg-warning/10 text-warning',
    },
    {
      key: 'average-order',
      label: <Trans message="Average order" />,
      value: metricValue(summary?.average_order_cents),
      icon: CircleDollarSignIcon,
      format: 'currency',
      tone: 'bg-muted text-muted-foreground',
    },
  ];

  return (
    <section
      aria-label="Sales summary"
      className="grid min-w-0 grid-cols-2 gap-3 xl:grid-cols-4"
    >
      {cards.map(card => {
        const Icon = card.icon;

        return (
          <Card key={card.key} size="sm" className="min-h-32 min-w-0 gap-3">
            <Card.Header>
              <Card.Title className="truncate text-sm font-normal text-muted-foreground">
                {card.label}
              </Card.Title>
              <Card.Action>
                <span
                  className={`flex size-9 items-center justify-center rounded-card-sm [&>svg]:size-4 ${card.tone}`}
                >
                  <Icon aria-hidden="true" />
                </span>
              </Card.Action>
            </Card.Header>
            <Card.Content>
              {card.value === null ? (
                <Skeleton className="h-8 w-28" />
              ) : card.value === undefined ? (
                <p className="text-2xl font-bold tracking-tight text-muted-foreground tabular-nums">
                  —
                </p>
              ) : card.format === 'currency' ? (
                <p className="truncate text-2xl font-bold tracking-tight tabular-nums">
                  <FormattedCurrency
                    valueInCents={card.value}
                    currency={currency}
                  />
                </p>
              ) : (
                <p className="text-2xl font-bold tracking-tight tabular-nums">
                  <FormattedNumber value={card.value} />
                </p>
              )}
            </Card.Content>
          </Card>
        );
      })}
    </section>
  );
}

function EngagementTrend({
  dateRange,
  onDateRangeChange,
}: {
  dateRange: DateRangeValue;
  onDateRangeChange: (dateRange: DateRangeValue) => void;
}) {
  const {localeCode} = useSelectedLocale();
  const {report, contentRef, isLoading, isError, refetch, isFetching} = useAsyncChart({
    dateRange,
    metric: 'events',
  });

  const isEmpty = !isLoading && !isError && !report?.data.length;

  return (
    <Card size="sm" className="min-w-0 lg:col-span-8">
      <Card.Header className="max-sm:flex max-sm:flex-col max-sm:items-stretch">
        <Card.Title>
          <Trans message="Engagement trend" />
        </Card.Title>
        <Card.Description>
          <Trans
            message=":count engagements in the selected period"
            values={{count: <FormattedNumber value={report?.total ?? 0} />}}
          />
        </Card.Description>
        <Card.Action className="max-sm:mt-2 max-sm:w-full max-sm:[&>button]:w-full">
          <ReportDateSelector
            value={dateRange}
            onChange={onDateRangeChange}
            compactOnMobile
          />
        </Card.Action>
      </Card.Header>
      <Card.Content ref={contentRef} className="relative h-72 min-w-0 flex-1">
        {!isLoading && !isError && !isEmpty && (
          <Chart.Container className="size-full">
            <AreaChart data={report?.data} margin={{left: 0, right: 8}}>
              <defs>
                <linearGradient
                  id="fillEngagements"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="5%"
                    stopColor="var(--chart-1)"
                    stopOpacity={0.3}
                  />
                  <stop
                    offset="95%"
                    stopColor="var(--chart-1)"
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={10}
                minTickGap={32}
                interval="preserveStartEnd"
                tickFormatter={(value, index) => {
                  const dataItem = report?.data[index];
                  if (!dataItem) return value;

                  return generateTimeChartLabel({
                    locale: localeCode,
                    granularity: report.granularity,
                    dataItem,
                  });
                }}
              />
              <YAxis dataKey="value" domain={[0, 'dataMax']} hide />
              <Chart.Tooltip
                content={
                  <Chart.TooltipContent
                    itemName={<Trans message="Engagements" />}
                    labelFormatter={(_, payload) =>
                      generateTimeChartTooltip({
                        locale: localeCode,
                        granularity: report?.granularity,
                        dataItem: payload?.[0]?.payload,
                      })
                    }
                  />
                }
              />
              <Area
                type="monotone"
                dataKey="value"
                fill="url(#fillEngagements)"
                stroke="var(--chart-1)"
                strokeWidth={2}
                dot={false}
                activeDot={{r: 4}}
              />
            </AreaChart>
          </Chart.Container>
        )}
        {isLoading && <Chart.LoadingIndicator />}
        {isError && <AnalyticsErrorState onRetry={refetch} isRetrying={isFetching} />}
        {isEmpty && (
          <OverviewEmptyState
            icon={ChartNoAxesCombinedIcon}
            title={<Trans message="No engagement activity yet" />}
            description={
              <Trans message="Activity in this date range will appear here." />
            }
          />
        )}
      </Card.Content>
    </Card>
  );
}

function TopLocations({dateRange}: {dateRange: DateRangeValue}) {
  const {report, contentRef, isLoading, isError, refetch, isFetching} = useAsyncChart({
    dateRange,
    metric: 'countries',
  });

  const locations = report?.data.slice(0, 5) ?? [];

  return (
    <Card size="sm" className="min-w-0 lg:col-span-4">
      <Card.Header>
        <Card.Title>
          <Trans message="Top locations" />
        </Card.Title>
        <Card.Description>
          <Trans message="Engagements by country" />
        </Card.Description>
        <Card.Action>
          <span className="flex size-8 items-center justify-center rounded-card-sm bg-muted text-muted-foreground [&>svg]:size-4">
            <MapPinIcon aria-hidden="true" />
          </span>
        </Card.Action>
      </Card.Header>
      <Card.Content ref={contentRef} className="min-h-64 flex-1">
        {isLoading ? (
          <RankedListSkeleton />
        ) : isError ? (
          <AnalyticsErrorState onRetry={refetch} isRetrying={isFetching} />
        ) : locations.length ? (
          <ol className="flex flex-col gap-4">
            {locations.map((location, index) => (
              <li key={`${location.code}-${location.label}`}>
                <div className="flex min-w-0 items-center gap-2 text-sm">
                  <span className="w-5 shrink-0 text-xs text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {location.label}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    <FormattedNumber value={location.value} /> ·{' '}
                    <FormattedNumber
                      value={location.percentage / 100}
                      style="percent"
                      maximumFractionDigits={0}
                    />
                  </span>
                </div>
                <Progress.Root
                  aria-label={location.label}
                  value={Math.min(location.percentage, 100)}
                  className="mt-2"
                >
                  <Progress.Track>
                    <Progress.Indicator />
                  </Progress.Track>
                </Progress.Root>
              </li>
            ))}
          </ol>
        ) : (
          <OverviewEmptyState
            icon={MapPinIcon}
            title={<Trans message="No location data yet" />}
            description={
              <Trans message="Country activity will appear after people engage with your content." />
            }
          />
        )}
      </Card.Content>
    </Card>
  );
}

function RecentOrders({dateRange}: {dateRange: DateRangeValue}) {
  const {data: salesData, isLoading, isError, refetch, isFetching} = useDashboardSales(dateRange);
  const {trans} = useTrans();
  const orders = salesData?.data.data?.slice(0, 5) ?? [];

  return (
    <Card size="sm" className="min-w-0 gap-4 rounded-card-sm lg:col-span-8">
      <Card.Header>
        <Card.Title>
          <Trans message="Recent orders" />
        </Card.Title>
        <Card.Action>
          <LinkButton to="/dashboard/orders" variant="outline" size="sm">
            <Trans message="View all" />
            <ChevronRightIcon data-icon="inline-end" aria-hidden="true" />
          </LinkButton>
        </Card.Action>
      </Card.Header>

      <Card.Content className="min-w-0">
        {isLoading ? (
          <div
            className="divide-y"
            aria-busy="true"
            aria-label={trans({message: 'Loading recent orders'})}
          >
            {[...Array(5)].map((_, index) => (
              <div
                key={index}
                className="grid grid-cols-[1fr_auto] items-center gap-4 px-3 py-3 md:grid-cols-[2fr_1.4fr_1fr_auto]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Skeleton className="size-9 shrink-0 rounded-card-sm" />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
                <Skeleton className="hidden h-4 w-24 md:block" />
                <Skeleton className="hidden h-5 w-20 rounded-card-sm md:block" />
                <Skeleton className="h-4 w-16 justify-self-end" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <SalesErrorState onRetry={refetch} isRetrying={isFetching} />
        ) : orders.length ? (
          <div
            role="region"
            aria-label={trans({message: 'Scrollable recent orders table'})}
            tabIndex={0}
            className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-card-sm border border-border focus-visible:outline-2 focus-visible:outline-foreground"
          >
            <Table.Root
              aria-label={trans({message: 'Recent orders'})}
              className="w-full border-separate border-spacing-0 text-sm [&_th]:border-b [&_th]:border-border [&_td]:border-b [&_td]:border-border/60 [&_tbody_tr:last-child_td]:border-b-0"
            >
              <Table.Header>
                <Table.Row className="bg-muted/30 hover:bg-muted/30">
                  <Table.Head className="h-10 min-w-52 px-3 text-xs font-medium text-muted-foreground">
                    <Trans message="Order" />
                  </Table.Head>
                  <Table.Head className="h-10 min-w-40 px-3 text-xs font-medium text-muted-foreground">
                    <Trans message="Customer" />
                  </Table.Head>
                  <Table.Head className="h-10 min-w-28 px-3 text-xs font-medium text-muted-foreground">
                    <Trans message="Status" />
                  </Table.Head>
                  <Table.Head className="h-10 min-w-28 px-3 text-end text-xs font-medium text-muted-foreground">
                    <Trans message="Total" />
                  </Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {orders.map(order => {
                  const orderDate = order.paid_at ?? order.created_at;
                  return (
                    <Table.Row key={order.uuid} className="hover:bg-muted/40">
                      <Table.Cell className="min-w-52 max-w-68 px-3 py-2.5 whitespace-normal">
                        <Link
                          to="/dashboard/orders"
                          data-slot="recent-order-row"
                          className="flex min-w-0 items-center gap-2.5 rounded-sm outline-offset-2 focus-visible:outline-2"
                        >
                          <span className="flex size-9 shrink-0 overflow-hidden rounded-card-sm bg-muted">
                            {order.product?.cover_url ? (
                              <img src={order.product.cover_url} alt="" className="size-full object-cover" />
                            ) : (
                              <span className="flex size-full items-center justify-center text-xs font-medium text-muted-foreground">
                                {Avatar.initials(order.product?.title) || 'P'}
                              </span>
                            )}
                          </span>
                          <span className="min-w-0">
                            <span
                              className="block truncate text-sm font-medium text-foreground"
                              title={order.product?.title ?? undefined}
                            >
                              {order.product?.title ?? <Trans message="Digital product" />}
                            </span>
                            <span className="block truncate font-mono text-xs text-muted-foreground tabular-nums">
                              {'#' + order.uuid.slice(0, 8)}
                            </span>
                          </span>
                        </Link>
                      </Table.Cell>
                      <Table.Cell className="min-w-40 max-w-52 px-3 py-2.5 whitespace-normal">
                        <span className="block truncate text-sm text-foreground">
                          {order.buyer_name?.trim() || <Trans message="Guest buyer" />}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {order.buyer_email?.trim() ||
                            (orderDate ? (
                              <FormattedRelativeTime date={orderDate} />
                            ) : (
                              <Trans message="Date unavailable" />
                            ))}
                        </span>
                      </Table.Cell>
                      <Table.Cell className="min-w-28 px-3 py-2.5 whitespace-nowrap">
                        <OrderStatusBadge status={order.status} />
                      </Table.Cell>
                      <Table.Cell className="min-w-28 px-3 py-2.5 text-end font-medium tabular-nums whitespace-nowrap">
                        <FormattedCurrency valueInCents={order.gross_amount_cents} currency={order.currency} />
                      </Table.Cell>
                    </Table.Row>
                  );
                })}
              </Table.Body>
            </Table.Root>
          </div>
        ) : (
          <OverviewEmptyState
            icon={ReceiptTextIcon}
            title={<Trans message="No orders yet" />}
            description={
              <Trans message="Your latest digital product orders will appear here." />
            }
          />
        )}
      </Card.Content>
    </Card>
  );
}

function TopReferrers({dateRange}: {dateRange: DateRangeValue}) {
  const {report, contentRef, isLoading, isError, refetch, isFetching} = useAsyncChart({
    dateRange,
    metric: 'referrers',
  });

  const referrers = report?.data.slice(0, 5) ?? [];

  return (
    <Card size="sm" className="min-w-0 lg:col-span-4">
      <Card.Header>
        <Card.Title>
          <Trans message="Top referrers" />
        </Card.Title>
        <Card.Description>
          <Trans message="Where engagement started" />
        </Card.Description>
        <Card.Action>
          <span className="flex size-8 items-center justify-center rounded-card-sm bg-muted text-muted-foreground [&>svg]:size-4">
            <Link2Icon aria-hidden="true" />
          </span>
        </Card.Action>
      </Card.Header>
      <Card.Content ref={contentRef} className="min-h-64 flex-1">
        {isLoading ? (
          <RankedListSkeleton />
        ) : isError ? (
          <AnalyticsErrorState onRetry={refetch} isRetrying={isFetching} />
        ) : referrers.length ? (
          <ol className="flex flex-col gap-4">
            {referrers.map((referrer, index) => (
              <li key={`${referrer.label}-${index}`}>
                <div className="flex min-w-0 items-center gap-2 text-sm">
                  <span className="w-5 shrink-0 text-xs text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {referrer.label ? (
                      formatReferrer(referrer.label)
                    ) : (
                      <Trans message="Direct, email or SMS" />
                    )}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    <FormattedNumber value={referrer.value} /> ·{' '}
                    <FormattedNumber
                      value={referrer.percentage / 100}
                      style="percent"
                      maximumFractionDigits={0}
                    />
                  </span>
                </div>
                <Progress.Root
                  aria-label={referrer.label}
                  value={Math.min(referrer.percentage, 100)}
                  className="mt-2"
                >
                  <Progress.Track>
                    <Progress.Indicator />
                  </Progress.Track>
                </Progress.Root>
              </li>
            ))}
          </ol>
        ) : (
          <OverviewEmptyState
            icon={Link2Icon}
            title={<Trans message="No referrer data yet" />}
            description={
              <Trans message="Traffic sources will appear after people engage with your content." />
            }
          />
        )}
      </Card.Content>
    </Card>
  );
}

function OrderStatusBadge({status}: {status: string}) {
  const label = recentOrderStatusLabel(status);
  if (!label) {
    return null;
  }

  return (
    <Badge
      variant={recentOrderStatusVariant(status)}
      className={
        status === 'manual_review' ||
        status === 'pending' ||
        status === 'pending_payment' ||
        status === 'verifying'
          ? 'bg-warning/10 text-warning'
          : undefined
      }
    >
      <span
        className={
          recentOrderStatusDotClass(status)
        }
        aria-hidden="true"
      />
      {label}
    </Badge>
  );
}

function recentOrderStatusLabel(status: string) {
  switch (status) {
    case 'pending':
    case 'pending_payment':
      return <Trans message="Pending" />;
    case 'verifying':
      return <Trans message="Verifying" />;
    case 'paid':
    case 'completed':
    case 'fulfilled':
      return <Trans message="Paid" />;
    case 'failed_verification':
      return <Trans message="Rejected" />;
    case 'manual_review':
      return <Trans message="Review" />;
    case 'expired':
      return <Trans message="Expired" />;
    default:
      return null;
  }
}

function recentOrderStatusVariant(
  status: string,
): 'positive' | 'destructive' | 'outline' | 'secondary' {
  switch (status) {
    case 'paid':
    case 'completed':
    case 'fulfilled':
      return 'positive';
    case 'failed_verification':
    case 'expired':
      return 'destructive';
    case 'manual_review':
      return 'outline';
    default:
      return 'secondary';
  }
}

function recentOrderStatusDotClass(status: string) {
  switch (status) {
    case 'paid':
    case 'completed':
    case 'fulfilled':
      return 'size-1.5 rounded-full bg-positive';
    case 'failed_verification':
    case 'expired':
      return 'size-1.5 rounded-full bg-destructive';
    default:
      return 'size-1.5 rounded-full bg-warning';
  }
}

function RankedListSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      {[...Array(5)].map((_, index) => (
        <div key={index} className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-12" />
          </div>
          <Skeleton className="h-2 w-full" />
        </div>
      ))}
    </div>
  );
}

function OverviewEmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: ReactNode;
  description: ReactNode;
}) {
  return (
    <Empty.Root className="min-h-52 border-0 p-6">
      <Empty.Header>
        <Empty.Media variant="icon">
          <Icon />
        </Empty.Media>
        <Empty.Title className="text-base">{title}</Empty.Title>
        <Empty.Description>{description}</Empty.Description>
      </Empty.Header>
    </Empty.Root>
  );
}

type WidgetRetryProps = {
  onRetry: () => Promise<unknown>;
  isRetrying: boolean;
};

function AnalyticsErrorState(props: WidgetRetryProps) {
  return <WidgetErrorState {...props} title={<Trans message="Unable to load analytics" />} />;
}

function SalesErrorState(props: WidgetRetryProps) {
  return <WidgetErrorState {...props} title={<Trans message="Unable to load orders" />} />;
}

function WidgetErrorState({title, onRetry, isRetrying}: WidgetRetryProps & {title: ReactNode}) {
  return (
    <Empty.Root className="min-h-52 border-0 p-6">
      <Empty.Header>
        <Empty.Media variant="icon"><CircleAlertIcon /></Empty.Media>
        <Empty.Title className="text-base">{title}</Empty.Title>
      </Empty.Header>
      <Empty.Content>
        <Button variant="outline" size="sm" disabled={isRetrying} onClick={() => void onRetry()}>
          {isRetrying ? <Trans message="Retrying…" /> : <Trans message="Retry" />}
        </Button>
      </Empty.Content>
    </Empty.Root>
  );
}

function useDashboardSales(dateRange?: DateRangeValue) {
  const workspaceId = useWorkspaceStore(s => s.activeWorkspace?.id);
  const from = dateRange?.start.toString().slice(0, 10);
  const to = dateRange?.end.toString().slice(0, 10);
  return useQuery({
    ...dashboardReadQueryOptions,
    queryKey: ['dashboard-sales-summary', workspaceId, from, to],
    queryFn: async ({signal}) => {
      const response = await apiClient.get<SalesResponse>(
        '/api/v1/storefront/direct-orders', {params: {gateway: 'chapa', from, to, per_page: 5}, signal, timeout: 15000},
      );
      return response.data;
    },
  });
}

type ReportMetric = keyof GenerateTrackedEventsReport200Data;

function useAsyncChart<Metric extends ReportMetric>({
  dateRange,
  metric,
}: {
  dateRange: DateRangeValue;
  metric: Metric;
}) {
  const [isEnabled, setIsEnabled] = useState(false);
  const workspaceId = useWorkspaceStore(s => s.activeWorkspace?.id);

  const params: Record<string, string> = {
    metric,
    dashboard: '1',
    ...(workspaceId ? {workspace_id: String(workspaceId)} : {}),
    start_date: dateRange.start.toAbsoluteString(),
    end_date: dateRange.end.toAbsoluteString(),
    timezone: dateRange.start.timeZone,
  };

  const query = useQuery({
    ...trackedEventsReportOptions(params),
    enabled: isEnabled,
    staleTime: 60000,
  });

  const observerRef = useRef<IntersectionObserver>(null);

  const contentRef = useCallback((element: HTMLDivElement | null) => {
    observerRef.current?.disconnect();
    if (element) {
      if (typeof IntersectionObserver === 'undefined') {
        setIsEnabled(true);
        return;
      }
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry?.isIntersecting) {
            setIsEnabled(true);
            observerRef.current?.disconnect();
            observerRef.current = null;
          }
        },
        {threshold: 0.1},
      );
      observerRef.current = observer;
      observer.observe(element);
    } else if (observerRef.current) {
      observerRef.current.disconnect();
    }
  }, []);

  return {
    report: query.data?.data?.[metric] as
      | GenerateTrackedEventsReport200Data[Metric]
      | undefined,
    isLoading: !isEnabled || query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    isFetching: query.isFetching,
    contentRef,
  };
}

function formatReferrer(value: string): string {
  try {
    const url = new URL(value);
    return url.hostname || value;
  } catch {
    return value;
  }
}
