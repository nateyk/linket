/** @vitest-environment jsdom */
import {render, screen, fireEvent, waitFor, within} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {MemoryRouter} from 'react-router';
import {expect, test, vi} from 'vitest';
import {apiClient} from '@common/http/query-client';
import {toast} from '@shadcn/toast/toast';
import {showHttpErrorToast} from '@common/http/errors/show-http-error-toast';
import {Component} from './admin-digital-product-detail-page';

vi.setConfig({testTimeout: 20000});

const fixture = vi.hoisted(() => ({
  product: {
    id: 17, title: 'Synthetic creator course', description: '<p>Creator description</p>',
    type: 'course', is_course: true, status: 'approved',
    has_pending_update: true, update_reverts_on_rejection: true,
    review_requested_at: '2026-12-30T12:00:00Z',
    approved_at: '2026-12-29T12:00:00Z', created_at: '2026-12-28T12:00:00Z',
    price_cents: 10000, currency: 'ETB', sales_count: 3, reviews_count: 2,
    creator: {id: 2, name: 'Synthetic creator', email: 'creator@example.test'},
    cover: {id: 4, name: 'Cover', url: '/test-cover.jpg'},
    files: [{id: 21, name: 'በጣምረጅምፋይልስም.pdf', extension: 'pdf', file_size: 1000, download_path: '/api/v1/admin/items/17/files/21'}],
    learning_outcomes: ['Outcome'],
    stores: [{id: 5, name: 'Synthetic storefront', short_url: 'https://store.test'}],
    course: {id: 5, chapters_count: 2, lessons_count: 3, published_lessons_count: 1},
    pending_changes: [{field: 'files', label: 'Files', before: '1', after: 'Replaced (1)'}],
    history: [{id: 1, event: 'update_reverted', actor_role: 'admin', actor: null,
      from_status: 'approved', to_status: 'approved', reason: 'Previous version restored',
      meta: {restored: ['file_ids']}, created_at: '2026-12-29T12:00:00Z'}],
  },
}));
vi.mock('@tanstack/react-query', async importOriginal => ({
  ...(await importOriginal<typeof import('@tanstack/react-query')>()),
  useSuspenseQuery: () => ({data: {data: fixture.product}, isFetching: false}),
}));
vi.mock('@common/http/query-client', () => ({apiClient: {get: vi.fn(), post: vi.fn()}}));
vi.mock('@shadcn/toast/toast', () => ({toast: {success: vi.fn()}}));
vi.mock('@common/http/errors/show-http-error-toast', () => ({showHttpErrorToast: vi.fn()}));
vi.mock('@ui/i18n/formatted-date', () => ({FormattedDate: ({date}: {date: string}) => <span>{date}</span>}));
vi.mock('@common/seo/static-page-title', () => ({StaticPageTitle: () => null}));
vi.mock('@common/core/use-show-global-loading-bar', () => ({useShowGlobalLoadingBar: () => {}}));
vi.mock('@app/digital-products/shared/product-statistics/statistics-panel', () => ({StatisticsPanel: () => <div>Statistics panel</div>}));
vi.mock('./admin-product-reviews-table', () => ({AdminProductReviewsTable: () => <div>Reviews panel</div>}));
vi.mock('./admin-digital-product-detail-queries', () => ({
  adminDigitalProductDetailBaseKey: ['items-detail'],
  adminDigitalProductDetailOptions: () => ({}),
}));

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}

function renderDetail() {
  const client = new QueryClient();
  return render(<MemoryRouter><QueryClientProvider client={client}>
    <DashboardLayoutContextProvider name="admin-items-detail-test">
      {() => <Component />}
    </DashboardLayoutContextProvider>
  </QueryClientProvider></MemoryRouter>);
}

test('review console renders real pending comparison, current content, course and admin file access', () => {
  renderDetail();
  expect(screen.getByRole('heading', {level: 1, name: 'Synthetic creator course'})).toBeTruthy();
  expect(screen.getByText('Updates pending')).toBeTruthy();
  expect(screen.getByText('Replaced (1)')).toBeTruthy();
  expect(screen.getByText('Creator description')).toBeTruthy();
  expect(screen.getByText('Outcome')).toBeTruthy();
  expect(screen.getByText('Chapters')).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Download'})).toBeTruthy();
  expect(screen.queryByRole('link', {name: 'View live'})).toBeNull();
  expect(screen.getByRole('button', {name: 'Approve'})).toBeTruthy();
  expect(screen.getByRole('tab', {name: 'History'})).toBeTruthy();
  expect(screen.getByRole('tab', {name: 'Statistics'})).toBeTruthy();
  expect(screen.getByRole('tab', {name: 'Reviews'})).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Reject'}));
  const dialog = screen.getByRole('dialog', {name: 'Reject product'});
  expect(dialog.textContent).toContain('restores the previous approved version');
  expect(screen.getByRole('textbox', {name: 'Rejection reason'})).toBeTruthy();
});

test('history identifies restoration rather than a raw backend event code', () => {
  renderDetail();
  fireEvent.click(screen.getByRole('tab', {name: 'History'}));
  expect(screen.getByText('Update rejected; previous version restored')).toBeTruthy();
  expect(screen.getByText(/Restored: file_ids/)).toBeTruthy();
});

test('checks the file with the API before starting the native same-origin attachment', async () => {
  vi.mocked(apiClient.get).mockResolvedValueOnce({data: {url: '/admin/items/17/files/21/download'}});
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function(this: HTMLAnchorElement) {
    expect(this.getAttribute('href')).toBe('/admin/items/17/files/21/download');
    expect(this.download).toBe('');
  });
  try {
    renderDetail();
    fireEvent.click(screen.getByRole('button', {name: 'Download'}));
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect(apiClient.get).toHaveBeenCalledWith('/api/v1/admin/items/17/files/21', {params: {prepare: 1}});
  } finally {
    click.mockRestore();
  }
});

test('a storage failure shows the error in admin rather than opening a blank tab', async () => {
  const error = new Error('Storage unavailable');
  vi.mocked(apiClient.get).mockRejectedValueOnce(error);
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  try {
    renderDetail();
    fireEvent.click(screen.getByRole('button', {name: 'Download'}));
    await waitFor(() => expect(showHttpErrorToast).toHaveBeenCalledWith(error, expect.anything()));
    expect(click).not.toHaveBeenCalled();
    expect((screen.getByRole('button', {name: 'Download'}) as HTMLButtonElement).disabled).toBe(false);
  } finally {
    click.mockRestore();
  }
});


test('approval uses the exact item endpoint and acknowledges the completed decision', async () => {
  vi.mocked(apiClient.post).mockResolvedValueOnce({data: {}});
  renderDetail();
  fireEvent.click(screen.getByRole('button', {name: 'Approve'}));
  await waitFor(() => expect(toast.success).toHaveBeenCalled());
  expect(apiClient.post).toHaveBeenCalledWith('/api/v1/admin/items/17/approve');
});

test('reject requires an explanatory reason and closes only after saving it', async () => {
  vi.mocked(apiClient.post).mockResolvedValueOnce({data: {}});
  renderDetail();
  fireEvent.click(screen.getByRole('button', {name: 'Reject'}));
  const dialog = screen.getByRole('dialog', {name: 'Reject product'});
  const submit = within(dialog).getByRole('button', {name: 'Reject'}) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.change(within(dialog).getByRole('textbox', {name: 'Rejection reason'}), {
    target: {value: '  Explain the changed file  '},
  });
  expect(submit.disabled).toBe(false);
  fireEvent.click(submit);
  await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith(
    '/api/v1/admin/items/17/reject', {reason: 'Explain the changed file'},
  ));
  await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Reject product'})).toBeNull());
});

test('approved product re-review requires a reason and explains past purchase access', async () => {
  fixture.product.has_pending_update = false;
  vi.mocked(apiClient.post).mockResolvedValueOnce({data: {}});
  try {
    renderDetail();
    fireEvent.click(screen.getByRole('button', {name: 'Send back for review'}));
    const dialog = screen.getByRole('dialog', {name: 'Send back for review'});
    expect(dialog.textContent).toContain('Past purchases stay available');
    const submit = within(dialog).getByRole('button', {name: 'Send back for review'}) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(within(dialog).getByRole('textbox', {name: 'Reason'}), {
      target: {value: 'Recheck the course material'},
    });
    fireEvent.click(submit);
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith(
      '/api/v1/admin/items/17/re-review', {reason: 'Recheck the course material'},
    ));
    await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Send back for review'})).toBeNull());
  } finally {
    fixture.product.has_pending_update = true;
  }
});

test('an unexpected attachment URL is refused before native navigation', async () => {
  vi.mocked(apiClient.get).mockResolvedValueOnce({data: {url: '/admin/items/90/files/21/download'}});
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  try {
    renderDetail();
    fireEvent.click(screen.getByRole('button', {name: 'Download'}));
    await waitFor(() => expect(showHttpErrorToast).toHaveBeenCalledWith(
      expect.objectContaining({message: 'Invalid download route'}), expect.anything(),
    ));
    expect(click).not.toHaveBeenCalled();
  } finally {
    click.mockRestore();
  }
});

test('legacy update without a snapshot explains removal, not restoration', () => {
  fixture.product.update_reverts_on_rejection = false;
  try {
    renderDetail();
    fireEvent.click(screen.getByRole('button', {name: 'Reject'}));
    expect(screen.getByRole('dialog', {name: 'Reject product'}).textContent)
      .toContain('No previous approved snapshot is available');
  } finally {
    fixture.product.update_reverts_on_rejection = true;
  }
});

test('statistics and review tabs still mount their original panels', () => {
  renderDetail();
  fireEvent.click(screen.getByRole('tab', {name: 'Statistics'}));
  expect(screen.getByText('Statistics panel')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', {name: 'Reviews'}));
  expect(screen.getByText('Reviews panel')).toBeTruthy();
});
