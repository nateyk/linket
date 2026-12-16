/** @vitest-environment jsdom */
import {apiClient} from '@common/http/query-client';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {act, fireEvent, render, screen, within} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {beforeEach, expect, test, vi} from 'vitest';
import {Component} from './digital-products-page';

vi.mock('@common/http/query-client', () => ({
  apiClient: {get: vi.fn()},
}));
vi.mock('@common/seo/static-page-title', () => ({
  StaticPageTitle: () => null,
}));
vi.mock('./create-product-dialog', () => ({
  CreateProductDialog: () => null,
}));

// Base UI ScrollArea uses the Web Animations API, which jsdom does not implement.
if (typeof Element.prototype.getAnimations !== 'function') {
  Object.defineProperty(Element.prototype, 'getAnimations', {
    configurable: true,
    value: () => [],
  });
}

const draft = {
  id: 1,
  title: 'Design foundations',
  price_cents: 0,
  currency: 'ETB',
  type: 'course',
  status: 'draft',
  sales_count: 0,
  gross_revenue_cents: 0,
};

function itemResponse(product: typeof draft, lastPage: number) {
  return {data: {data: [product], meta: {last_page: lastPage}}};
}

function renderPage() {
  render(
    <MemoryRouter>
      <DashboardLayoutContextProvider name="test">
        {() => <Component />}
      </DashboardLayoutContextProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

test('single-page drafts leave out pagination and unused sales metrics', async () => {
  vi.mocked(apiClient.get).mockResolvedValue(itemResponse(draft, 1));
  renderPage();

  await screen.findByText('Design foundations');
  expect(screen.queryByRole('navigation', {name: 'Product pages'})).toBeNull();
  expect(screen.queryByText('0 sales')).toBeNull();
});

test('returns to the last available page if a page disappears', async () => {
  vi.mocked(apiClient.get)
    .mockResolvedValueOnce(itemResponse(draft, 2))
    .mockResolvedValueOnce({data: {data: [], meta: {last_page: 1}}})
    .mockResolvedValueOnce(itemResponse(draft, 1));
  renderPage();

  const pages = await screen.findByRole('navigation', {name: 'Product pages'});
  fireEvent.click(within(pages).getByRole('button', {name: 'Next'}));

  await screen.findByText('Design foundations');
  expect(apiClient.get).toHaveBeenNthCalledWith(
    2,
    '/api/v1/items',
    {params: expect.objectContaining({page: 2})},
  );
  expect(apiClient.get).toHaveBeenNthCalledWith(
    3,
    '/api/v1/items',
    {params: expect.objectContaining({page: 1})},
  );
  expect(screen.queryByRole('navigation', {name: 'Product pages'})).toBeNull();
});

test('ignores a superseded page response after the search changes', async () => {
  const pendingPage = Promise.withResolvers<ReturnType<typeof itemResponse>>();
  vi.mocked(apiClient.get)
    .mockResolvedValueOnce(itemResponse(draft, 2))
    .mockImplementationOnce(() => pendingPage.promise)
    .mockResolvedValueOnce(itemResponse({...draft, title: 'Search result'}, 1));
  renderPage();

  const pages = await screen.findByRole('navigation', {name: 'Product pages'});
  fireEvent.click(within(pages).getByRole('button', {name: 'Next'}));
  fireEvent.change(screen.getByRole('searchbox', {name: 'Search products'}), {
    target: {value: 'Search result'},
  });
  await screen.findByText('Search result');

  await act(async () => {
    pendingPage.resolve(itemResponse(draft, 2));
  });

  expect(screen.getByText('Search result')).toBeTruthy();
  expect(screen.queryByText('Design foundations')).toBeNull();
  expect(screen.queryByRole('navigation', {name: 'Product pages'})).toBeNull();
});

test('reports reveals distinct course, sales and review links', async () => {
  vi.mocked(apiClient.get).mockResolvedValue(itemResponse(draft, 1));
  renderPage();

  fireEvent.click(
    await screen.findByRole('button', {name: 'More product actions'}),
  );
  expect(
    screen.getByRole('menuitem', {name: 'Edit course'}).getAttribute('href'),
  ).toBe('/dashboard/items/1/course');
  fireEvent.click(screen.getByRole('menuitem', {name: 'Reports'}));

  expect(
    (await screen.findByRole('menuitem', {name: 'Course analytics'})).getAttribute('href'),
  ).toBe('/dashboard/items/1/course/analytics');
  expect(
    screen.getByRole('menuitem', {name: 'Sales statistics'}).getAttribute('href'),
  ).toBe('/dashboard/items/1/statistics');
  expect(
    screen.getByRole('menuitem', {name: 'Customer reviews'}).getAttribute('href'),
  ).toBe('/dashboard/items/1/reviews');
});
