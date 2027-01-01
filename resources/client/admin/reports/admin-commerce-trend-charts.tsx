import type {CommerceInsights} from './admin-commerce-insights';
import {Chart} from '@shadcn/chart/chart';
import {useSelectedLocale} from '@ui/i18n/selected-locale';
import {useMemo} from 'react';
import {Area, AreaChart, CartesianGrid, XAxis, YAxis} from 'recharts';

export function SalesTrendChart({data}: {data: CommerceInsights}) {
  const {localeCode} = useSelectedLocale();
  const chartData = useMemo(
    () =>
      data.trend.map(item => ({
        ...item,
        grossSales: item.gross_sales_cents / 100,
        netSales: item.net_sales_cents / 100,
      })),
    [data.trend],
  );
  const formatDate = (date: string) =>
    new Intl.DateTimeFormat(localeCode, {month: 'short', day: 'numeric'}).format(
      new Date(`${date}T00:00:00Z`),
    );
  return (
    <Chart.Container className="size-full">
      <AreaChart data={chartData} margin={{left: 0, right: 8}}>
        <defs>
          <linearGradient id="adminNetSales" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.32} />
            <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.03} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={10}
          minTickGap={32}
          tickFormatter={formatDate}
        />
        <YAxis hide />
        <Chart.Tooltip
          content={
            <Chart.TooltipContent
              labelFormatter={label => formatDate(String(label))}
            />
          }
        />
        <Area
          type="monotone"
          dataKey="grossSales"
          name={`Gross sales (${data.currency})`}
          stroke="var(--chart-2)"
          fill="transparent"
          strokeWidth={1.5}
          strokeDasharray="4 4"
          dot={false}
        />
        <Area
          type="monotone"
          dataKey="netSales"
          name={`Net sales (${data.currency})`}
          stroke="var(--chart-1)"
          fill="url(#adminNetSales)"
          strokeWidth={2}
          dot={false}
          activeDot={{r: 4}}
        />
      </AreaChart>
    </Chart.Container>
  );
}

export function CreatorGrowthChart({data}: {data: CommerceInsights}) {
  return (
    <Chart.Container className="size-full">
      <AreaChart data={data.creator_trend}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" />
        <YAxis hide />
        <Chart.Tooltip />
        <Area
          type="monotone"
          dataKey="new_creators"
          name="New creators"
          stroke="var(--chart-2)"
          fill="var(--chart-2)"
          fillOpacity={0.12}
        />
      </AreaChart>
    </Chart.Container>
  );
}
