/** @vitest-environment jsdom */
import {render, screen, waitFor} from '@testing-library/react';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {MemoryRouter} from 'react-router';
import {expect, test, vi} from 'vitest';
import {Component} from './tracking-pixels-datatable-page';

vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({branding: {site_name: 'Linket'}, links: {}}),
}));
vi.mock('@app/dashboard/use-datatable-route-type', () => ({
  useDatatableRouteType: () => ({routeType: 'dashboard', isForCurrentUser: true}),
}));
vi.mock('@common/core/use-show-global-loading-bar', () => ({useShowGlobalLoadingBar: () => {}}));
vi.mock('@shadcn/table/utils/use-table-query-state', () => ({
  useTableQueryState: () => ({
    queryState: {is_archived: 'false', sort: {}},
    setQueryState: vi.fn(), isFiltering: false, searchParams: {}, isLoading: false,
  }),
}));
vi.mock('@tanstack/react-query', async importOriginal => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useSuspenseQuery: () => ({data: {data: [], total: 0}}),
}));
vi.mock('@app/dashboard/tracking-pixels/tracking-pixels-queries', () => ({
  listTrackingPixelsOptions: () => ({}),
  archiveTrackingPixelsOptions: () => ({}),
  unarchiveTrackingPixelsOptions: () => ({}),
}));
vi.mock('@app/dashboard/tracking-pixels/crupdate-dialog/create-pixel-dialog', () => ({
  CreatePixelDialog: () => null,
}));
vi.mock('@app/dashboard/tracking-pixels/tracking-pixels-datatable-page/delete-tracking-pixels-dialog', () => ({
  DeleteTrackingPixelsDialog: () => null,
}));
vi.mock('@app/dashboard/tracking-pixels/tracking-pixels-datatable-page/tracking-pixel-card', () => ({
  TrackingPixelCard: () => null,
}));
vi.mock('@app/dashboard/upgrade/permission-aware-button', () => ({PermissionAwareButton: () => null}));
vi.mock('@common/admin/ads/ad-host', () => ({AdHost: () => null}));
vi.mock('@common/datatable/filters/add-filter-button', () => ({AddFilterButton: () => null}));
vi.mock('@common/datatable/filters/filter-list/filter-list', () => ({FilterList: () => null}));
vi.mock('@common/ui/footer/footer', () => ({Footer: () => null}));
vi.mock('@shadcn/table/utils/table-pagination', () => ({BackendPagination: () => null}));
vi.mock('@shadcn/table/utils/table-sort-button', () => ({TableSortButton: () => null}));

test('tracking pixels renders a semantic page heading and replaces the previous route title', async () => {
  document.title = 'Withdrawals - Linket';
  render(
    <MemoryRouter initialEntries={['/dashboard/pixels']}>
      <DashboardLayoutContextProvider name="tracking-pixels-test">
        {() => <Component />}
      </DashboardLayoutContextProvider>
    </MemoryRouter>,
  );
  expect(await screen.findByRole('heading', {level: 1, name: /^Tracking pixels$/})).toBeTruthy();
  await waitFor(() => expect(document.title).toBe('Tracking pixels - Linket'));
  expect(screen.getByRole('button', {name: 'About tracking pixels'})).toBeTruthy();
});
