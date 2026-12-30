/** @vitest-environment jsdom */
import {fireEvent, render, screen} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {MemoryRouter} from 'react-router';
import {expect, test, vi} from 'vitest';
import {Component} from './admin-digital-products-page';

vi.setConfig({testTimeout: 20000});

const fixture = vi.hoisted(() => ({
  setQueryState: vi.fn(),
  queryState: {scope: '', status: null, query: '', sort: null, page: 1, per_page: 15},
  deferredSearchParams: {},
  product: {
    id: 21, title: 'Synthetic ebook', type: 'ebook', price_cents: 0, currency: 'ETB',
    status: 'approved', has_pending_update: true, update_reverts_on_rejection: true,
    creator: {id: 2, name: 'Synthetic creator', email: 'creator@example.test'},
    created_at: '2026-12-29', review_requested_at: '2026-12-30', reviews_count: 5,
    hidden_reviews_count: 1, cover: null,
  },
}));
vi.mock('@shadcn/table/utils/use-table-query-state', () => ({
  useTableQueryState: () => ({
    queryState: fixture.queryState, deferredSearchParams: fixture.deferredSearchParams,
    setQueryState: fixture.setQueryState, isFiltering: false, isLoading: false,
  }),
}));
vi.mock('@tanstack/react-query', async importOriginal => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useSuspenseQuery: () => ({data: {
    data: [fixture.product],
    meta: {total: 20, counters: {updated: {total: 1}, archived: {total: 2}, total: {total: 20}}},
    links: {},
  }}),
}));
vi.mock('@common/seo/static-page-title', () => ({StaticPageTitle: () => null}));
vi.mock('@common/core/use-show-global-loading-bar', () => ({useShowGlobalLoadingBar: () => {}}));
vi.mock('@ui/i18n/formatted-date', () => ({FormattedDate: ({date}: {date: string}) => <span>{date}</span>}));
vi.mock('@ui/utils/hooks/use-media-query', () => ({useMediaQuery: () => true}));

test('single heading with queue actions, genuine product metadata and filtered pagination', () => {
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <DashboardLayoutContextProvider name="admin-items-list-test">
      {() => <Component />}
    </DashboardLayoutContextProvider>
  </QueryClientProvider></MemoryRouter>);
  expect(screen.getAllByRole('heading', {name: 'Items', level: 1})).toHaveLength(1);
  expect(screen.getByRole('link', {name: 'Synthetic ebook'}).getAttribute('href')).toBe('/admin/items/21');
  expect(screen.getByText('Ebook · #21')).toBeTruthy();
  expect(screen.getByRole('columnheader', {name: 'Reviews'})).toBeTruthy();
  expect(document.querySelector('button button')).toBeNull();
  expect(screen.getByRole('button', {name: 'Actions for Synthetic ebook'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Updates pending 1'}));
  expect(fixture.setQueryState).toHaveBeenCalledWith(
    {scope: 'updated', status: null}, {resetPage: true},
  );
  fireEvent.click(screen.getByRole('button', {name: 'Archived 2'}));
  expect(fixture.setQueryState).toHaveBeenCalledWith(
    {scope: null, status: {value: 'archived', operator: 'eq'}}, {resetPage: true},
  );
  fireEvent.change(screen.getByRole('textbox', {name: 'Search items'}), {target: {value: 'ebook'}});
  expect(fixture.setQueryState).toHaveBeenCalledWith({query: 'ebook'});
});
