import {AdminReportOutletContext} from '@app/admin/reports/admin-insights-page-layout';
import {generateVisitorsReport} from '@app/gen/analytics';
import {VisitorsReportCharts} from '@common/admin/analytics/visitors-report-charts';
import {Alert} from '@shadcn/alert/alert';
import {Button} from '@shadcn/button/button';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {useQuery} from '@tanstack/react-query';
import {useOutletContext} from 'react-router';

export function Component() {
  const {dateRange} = useOutletContext<AdminReportOutletContext>();
  const params = {
    start_date: dateRange.start.toAbsoluteString(),
    end_date: dateRange.end.toAbsoluteString(),
    timezone: dateRange.start.timeZone,
  };
  const {data, isPending, isError, refetch} = useQuery({
    staleTime: Infinity,
    queryKey: ['admin-visitors-report', params],
    queryFn: async ({signal}) => {
      const result = await generateVisitorsReport(params, {signal});
      if (typeof result.data?.page_views?.total !== 'number') {
        throw new Error('Missing page views in analytics response');
      }
      return result;
    },
  });
  if (isError) {
    return (
      <Alert.Root variant="destructive">
        <Alert.Title>
          <Trans message="Visitor analytics unavailable" />
        </Alert.Title>
        <Alert.Description>
          <Trans message="The report could not be loaded. Please try again." />
        </Alert.Description>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          <Trans message="Retry" />
        </Button>
      </Alert.Root>
    );
  }
  if (isPending) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 py-5 text-muted-foreground"
      >
        <Spinner />
        <Trans message="Loading visitor analytics" />
      </div>
    );
  }
  return <VisitorsReportCharts isLoading={false} report={data?.data} />;
}
