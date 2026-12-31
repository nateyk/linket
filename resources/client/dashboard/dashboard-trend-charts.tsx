import type {GenerateTrackedEventsReport200Data} from '@app/gen/schemas/generate-tracked-events-report200-data';
import {Chart} from '@shadcn/chart/chart';
import {generateTimeChartLabel, generateTimeChartTooltip} from '@shadcn/chart/chart-utils';
import {formatMoney} from '@ui/i18n/format-money';
import {useSelectedLocale} from '@ui/i18n/selected-locale';
import {Trans} from '@ui/i18n/trans';
import {Area, AreaChart, CartesianGrid, XAxis, YAxis} from 'recharts';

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

export function SalesTrendChart({
  trendData,
  currency,
}: {
  trendData: {date: string; amount_cents: number}[];
  currency: string;
}) {
  const {localeCode} = useSelectedLocale();
  return (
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
  );
}

export function EngagementTrendChart({
  report,
}: {
  report: NonNullable<GenerateTrackedEventsReport200Data['events']>;
}) {
  const {localeCode} = useSelectedLocale();
  return (
    <Chart.Container className="size-full">
      <AreaChart data={report.data} margin={{left: 0, right: 8}}>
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
            const dataItem = report.data[index];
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
                  granularity: report.granularity,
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
  );
}
