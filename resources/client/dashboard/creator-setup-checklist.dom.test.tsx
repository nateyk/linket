/** @vitest-environment jsdom */
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {afterEach, expect, it, vi} from 'vitest';
import {CreatorSetupChecklist} from './creator-setup-checklist';

const api = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@common/http/query-client', () => ({apiClient: api}));
vi.mock('@common/auth/use-auth', () => ({useAuth: () => ({user: {id: 77}})}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message, values}: {message: string; values?: Record<string, string | number>}) => Object.entries(values ?? {}).reduce((text, [key, value]) => text.replace(`:${key}`, String(value)), message)}));
vi.mock('@ui/i18n/use-trans', () => ({
  useTrans: () => ({
    trans: ({message, values}: {message: string; values?: Record<string, string | number>}) =>
      Object.entries(values ?? {}).reduce((text, [key, value]) => text.replace(':' + key, String(value)), message),
  }),
}));
vi.mock('@shadcn/skeleton/skeleton', () => ({Skeleton: 'div'}));
vi.mock('react-router', () => ({
  Link: ({to, state, ...props}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    state?: {openStoreCreation: boolean};
  }) => <a href={to} data-open-creation={state?.openStoreCreation} {...props} />,
}));
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.resetAllMocks();
});


it('derives setup completion from stores, product files, and usable receiving accounts', async () => {
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/creator-setup/preference') return Promise.resolve({data: {dismissed: false}});
    if (url === '/api/v1/stores') return Promise.resolve({data: {data: [{id: 9}]}});
    if (url === '/api/v1/storefront/products') return Promise.resolve({data: {data: [{id: 22, status: 'pending_approval', files: [{id: 1}], biolink_ids: [], sales_count: 0}]}});
    if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: [{is_active: true, status: 'active', approved_at: '2026-11-30T00:00:00Z'}]}});
    throw new Error(`Unexpected URL: ${url}`);
  });
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);

  expect(await screen.findByText('3 of 4 setup steps complete')).toBeTruthy();
  expect(screen.getByText('75%')).toBeTruthy();

  expect(screen.getByText('Create your storefront')).toBeTruthy();
  expect(screen.getByText('Add your first product')).toBeTruthy();
  expect(screen.getByText('Set up payouts')).toBeTruthy();
  expect(screen.getByText('Review and publish')).toBeTruthy();
  expect(screen.getByRole('link', {name: 'Review product'}).getAttribute('href')).toBe('/dashboard/items/22/edit');
  const currentStep = document.querySelector('li[aria-current="step"]');
  expect(currentStep?.textContent).toContain('Review and publish');
  expect(currentStep?.querySelector('svg.lucide-clipboard-check[aria-hidden="true"]')).toBeTruthy();
  expect(currentStep?.textContent).not.toMatch(/^4/);
  expect(screen.getByRole('list', {name: 'Setup steps'}).querySelectorAll('li')).toHaveLength(4);
  expect(document.querySelector('[data-slot="collapsible-trigger"]')).toBeNull();
  expect(screen.getByText('Next step')).toBeTruthy();
  expect(currentStep?.querySelector('a')?.className).toContain('bg-primary');
  expect(screen.getAllByText('Complete')).toHaveLength(3);
  expect(screen.getByRole('list', {name: 'Setup steps'}).className).toContain('divide-y');
});


it('uses the shared card and progress primitives without an accordion for setup progress', async () => {
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/creator-setup/preference') return Promise.resolve({data: {dismissed: false}});
    if (url === '/api/v1/stores') return Promise.resolve({data: {data: [{id: 9}]}});
    if (url === '/api/v1/storefront/products') return Promise.resolve({data: {data: [{id: 22, status: 'pending_approval', files: [{id: 1}], biolink_ids: [], sales_count: 0}]}});
    if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: [{is_active: true, status: 'active', approved_at: '2026-11-30T00:00:00Z'}]}});
    throw new Error(`Unexpected URL: ${url}`);
  });
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);

  expect(await screen.findByText('3 of 4 setup steps complete')).toBeTruthy();
  expect(document.querySelector('[data-slot="card"]')).toBeTruthy();
  const progress = screen.getByRole('progressbar', {
    name: '3 of 4 setup steps complete',
  });
  expect(progress.getAttribute('aria-valuenow')).toBe('75');
  expect(progress.getAttribute('aria-valuetext')).toBe('3 of 4 setup steps complete');
  expect(document.querySelector('[data-slot="collapsible-trigger"]')).toBeNull();
  expect(screen.queryByRole('button', {name: 'Remove setup checklist from dashboard'})).toBeNull();
});

function mockCompletedSetup() {
  let dismissed = false;
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/creator-setup/preference') return Promise.resolve({data: {dismissed}});
    if (url === '/api/v1/stores') return Promise.resolve({data: {data: [{id: 9}]}});
    if (url === '/api/v1/storefront/products') return Promise.resolve({data: {data: [{id: 22, status: 'approved', files: [{id: 1}], biolink_ids: [9]}]}});
    if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: [{is_active: true, status: 'active'}]}});
    throw new Error(`Unexpected URL: ${url}`);
  });
  api.post.mockImplementation(async () => {
    dismissed = true;
    return {data: {dismissed: true}};
  });
}

it('persists dismissal across a fresh browser cache and stops loading setup resources', async () => {
  mockCompletedSetup();
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  const view = render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);
  expect(await screen.findByText('Storefront setup complete')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Remove setup checklist from dashboard'}));
  await waitFor(() => expect(screen.queryByText('Storefront setup complete')).toBeNull());
  expect(api.post).toHaveBeenCalledWith('/api/v1/creator-setup/dismiss');

  view.unmount();
  localStorage.clear();
  api.get.mockClear();
  const nextClient = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={nextClient}><CreatorSetupChecklist /></QueryClientProvider>);
  await waitFor(() => expect(nextClient.getQueryData(['creator-setup-checklist', 77])).toMatchObject({dismissed: true}));
  expect(screen.queryByText('Storefront setup complete')).toBeNull();
  expect(api.get.mock.calls.map(call => call[0])).toEqual(['/api/v1/creator-setup/preference']);
});

it('keeps the completed guide visible and offers retry if saving fails', async () => {
  mockCompletedSetup();
  api.post.mockRejectedValueOnce(new Error('offline'));
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);
  await screen.findByText('Storefront setup complete');
  fireEvent.click(screen.getByRole('button', {name: 'Remove setup checklist from dashboard'}));
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByText('Storefront setup complete')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Remove setup checklist from dashboard'}));
  await waitFor(() => expect(screen.queryByText('Storefront setup complete')).toBeNull());
});

it('migrates a previously dismissed browser preference to the authenticated account', async () => {
  mockCompletedSetup();
  localStorage.setItem('creator-setup-checklist-dismissed-v1:77', 'true');
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);
  await waitFor(() => expect(client.getQueryData(['creator-setup-checklist', 77])).toMatchObject({dismissed: true}));
  expect(api.post).toHaveBeenCalledWith('/api/v1/creator-setup/dismiss');
  expect(screen.queryByText('Storefront setup complete')).toBeNull();
});

it('does not count an approved course as published until its lessons are published', async () => {
  const product = {id: 22, status: 'approved', is_course: true, files: [], biolink_ids: [9], sales_count: 0, course: {published_at: null as string | null}};
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/creator-setup/preference') return Promise.resolve({data: {dismissed: false}});
    if (url === '/api/v1/stores') return Promise.resolve({data: {data: [{id: 9}]}});
    if (url === '/api/v1/storefront/products') return Promise.resolve({data: {data: [structuredClone(product)]}});
    if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: [{is_active: true, status: 'active', approved_at: '2026-11-30T00:00:00Z'}]}});
    throw new Error(`Unexpected URL: ${url}`);
  });
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);

  expect(await screen.findByText('3 of 4 setup steps complete')).toBeTruthy();
  expect(screen.getByRole('link', {name: 'Review product'}).getAttribute('href')).toBe('/dashboard/items/22/course');

  product.course.published_at = '2026-10-30T00:00:00Z';
  await act(() => client.invalidateQueries({queryKey: ['creator-setup-checklist']}));

  expect(await screen.findByText('4 of 4 setup steps complete', {exact: false})).toBeTruthy();
});



it('completes setup when an approved product is placed on a creator storefront before the first sale', async () => {
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/creator-setup/preference') return Promise.resolve({data: {dismissed: false}});
    if (url === '/api/v1/stores') return Promise.resolve({data: {data: [{id: 9}]}});
    if (url === '/api/v1/storefront/products') return Promise.resolve({data: {data: [{
      id: 22,
      status: 'approved',
      files: [{id: 1}],
      biolink_ids: [9],
      sales_count: 0,
    }]}});
    if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: [{is_active: true, status: 'active', approved_at: '2026-11-30T00:00:00Z'}]}});
    throw new Error(`Unexpected URL: ${url}`);
  });
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);

  expect(await screen.findByText('4 of 4 setup steps complete', {exact: false})).toBeTruthy();
  expect(screen.queryByRole('link', {name: 'Review storefront'})).toBeNull();
});

it('refreshes progress when returning to the dashboard after completing a setup step', async () => {
  let stores: Array<{id: number}> = [];
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/creator-setup/preference') return Promise.resolve({data: {dismissed: false}});
    if (url === '/api/v1/stores') return Promise.resolve({data: {data: stores}});
    if (url === '/api/v1/storefront/products' || url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: []}});
    throw new Error(`Unexpected URL: ${url}`);
  });
  const client = new QueryClient({defaultOptions: {queries: {retry: false, staleTime: 30000}}});
  const dashboard = () => <QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>;
  const page = render(dashboard());
  expect(await screen.findByText('0 of 4 setup steps complete')).toBeTruthy();
  const createStore = screen.getByRole('link', {name: 'Create storefront'});
  expect(createStore.getAttribute('href')).toBe('/dashboard/stores');
  expect(createStore.getAttribute('data-open-creation')).toBe('true');
  expect(screen.queryByRole('link', {name: 'Review storefront'})).toBeNull();
  expect(screen.getByText('Waiting')).toBeTruthy();

  page.unmount();
  stores = [{id: 9}];
  render(dashboard());
  expect(await screen.findByText('1 of 4 setup steps complete')).toBeTruthy();
  expect(screen.queryByRole('link', {name: 'Create storefront'})).toBeNull();
  expect(screen.getByRole('link', {name: 'Add product'}).getAttribute('href')).toBe('/dashboard/items/new');
});

it('sends creators to finish an existing draft before counting the product step', async () => {
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/creator-setup/preference') return Promise.resolve({data: {dismissed: false}});
    if (url === '/api/v1/stores') {
      return Promise.resolve({data: {data: [{id: 9}]}});
    }
    if (url === '/api/v1/storefront/products') {
      return Promise.resolve({data: {data: [{id: 22, status: 'draft', files: []}]}});
    }
    return Promise.resolve({data: {data: []}});
  });
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);

  expect(await screen.findByText('1 of 4 setup steps complete')).toBeTruthy();
  expect(screen.getByRole('link', {name: 'Finish product'}).getAttribute('href')).toBe('/dashboard/items/22/edit');
  expect(screen.getByRole('link', {name: 'Add payout account'}).getAttribute('href')).toBe('/account-settings/receiving-accounts');
  expect(screen.getByText('Waiting')).toBeTruthy();
});


it('refreshes approval and storefront placement while the dashboard stays open', async () => {
  const product = {id: 22, status: 'pending_approval', files: [{id: 1}], biolink_ids: [123], sales_count: 0};
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/creator-setup/preference') return Promise.resolve({data: {dismissed: false}});
    if (url === '/api/v1/stores') return Promise.resolve({data: {data: [{id: 9}]}});
    if (url === '/api/v1/storefront/products') return Promise.resolve({data: {data: [structuredClone(product)]}});
    if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: [{is_active: true, status: 'active', approved_at: '2026-11-30T00:00:00Z'}]}});
    throw new Error(`Unexpected URL: ${url}`);
  });
  vi.useFakeTimers();
  try {
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
    render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(screen.getByText('3 of 4 setup steps complete')).toBeTruthy();
    product.status = 'approved';
    await act(async () => { await vi.advanceTimersByTimeAsync(30010); });
    expect(screen.getByText('3 of 4 setup steps complete')).toBeTruthy();
    expect(screen.getByRole('link', {name: 'Review storefront'}).getAttribute('href')).toBe('/dashboard/stores/9');
    product.biolink_ids = [9];
    await act(async () => { await vi.advanceTimersByTimeAsync(30010); });
    expect(screen.getByText('4 of 4 setup steps complete', {exact: false})).toBeTruthy();
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});

it('counts a saved payout account that is awaiting approval', async () => {
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/creator-setup/preference') return Promise.resolve({data: {dismissed: false}});
    if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: [{is_active: true, status: 'pending_verification', approved_at: null}]}});
    return Promise.resolve({data: {data: []}});
  });
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);
  expect(await screen.findByText('1 of 4 setup steps complete')).toBeTruthy();
});

it('keeps payout setup complete when the configured bank is unavailable', async () => {
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/creator-setup/preference') return Promise.resolve({data: {dismissed: false}});
    if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: [{is_active: true, status: 'active', bank_enabled: false}]}});
    return Promise.resolve({data: {data: []}});
  });
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);
  expect(await screen.findByText('1 of 4 setup steps complete')).toBeTruthy();
});


it('keeps payout setup actionable when the account was rejected or disabled', async () => {
  api.get.mockImplementation((url: string) => url === '/api/v1/creator-setup/preference' ? Promise.resolve({data: {dismissed: false}}) : Promise.resolve({data: {data:
    url === '/api/v1/items/payout-methods'
      ? [{is_active: true, status: 'rejected'}, {is_active: false, status: 'active'}]
      : [],
  }}));
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);

  expect(await screen.findByText('0 of 4 setup steps complete')).toBeTruthy();
  expect(screen.getByRole('link', {name: 'Add payout account'}).getAttribute('href')).toBe('/account-settings/receiving-accounts');
});

it('replaces all completed tiles with a compact success state', async () => {
  api.get.mockImplementation((url: string) => {
    if (url === '/api/v1/creator-setup/preference') return Promise.resolve({data: {dismissed: false}});
    if (url === '/api/v1/stores') return Promise.resolve({data: {data: [{id: 9}]}});
    if (url === '/api/v1/storefront/products') return Promise.resolve({data: {data: [{id: 22, status: 'approved', files: [{id: 1}], biolink_ids: [9], sales_count: 1}]}});
    if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: [{is_active: true, status: 'active'}]}});
    throw new Error(`Unexpected URL: ${url}`);
  });
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(<QueryClientProvider client={client}><CreatorSetupChecklist /></QueryClientProvider>);
  await screen.findByText('Storefront setup complete');
  expect(screen.queryByText('Review and publish')).toBeNull();
  expect(document.querySelector('[aria-current="step"]')).toBeNull();
  expect(screen.queryByRole('list', {name: 'Setup steps'})).toBeNull();
  expect(screen.getByRole('button', {name: 'Remove setup checklist from dashboard'})).toBeTruthy();
});
