import {dashboardReadQueryOptions} from '@app/dashboard/shared/dashboard-read-query-options';
import {apiClient} from '@common/http/query-client';
import {queryOptions} from '@tanstack/react-query';
import type {DateRangeValue} from '@ui/forms/input-field/date/date-range-picker/date-range-value';
import {DateRangePresets} from '@ui/forms/input-field/date/date-range-picker/dialog/date-range-presets';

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

// Share both the default date and exact cache key between the static route
// loader and the three Overview widgets. The router can start the read
// without waiting for the heavier Overview/chart module to download.
export function defaultDashboardDateRange() {
  return DateRangePresets[2]!.getRangeValue();
}

export function dashboardSalesOptions(
  workspaceId: number | undefined,
  dateRange?: DateRangeValue,
) {
  const from = dateRange?.start.toString().slice(0, 10);
  const to = dateRange?.end.toString().slice(0, 10);
  return queryOptions({
    ...dashboardReadQueryOptions,
    queryKey: ['dashboard-sales-summary', workspaceId, from, to],
    queryFn: async ({signal}) => {
      const response = await apiClient.get<SalesResponse>(
        '/api/v1/storefront/direct-orders',
        {
          // Pin the request to the key's workspace, including a retry after
          // the user switches workspaces. Server authorization still applies.
          params: {gateway: 'chapa', from, to, per_page: 5, workspace_id: workspaceId},
          signal,
          timeout: 15000,
        },
      );
      return response.data;
    },
  });
}
