/** @vitest-environment jsdom */
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {Suspense, type ReactNode} from 'react';
import {MemoryRouter, useLocation} from 'react-router';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {Component as Checkout} from './checkout';
import {ChapaCheckoutForm} from './chapa/chapa-checkout-form';
import {Component as ChapaReturn} from './chapa/checkout-chapa-done';

const state = vi.hoisted(() => ({
  available: true,
  post: vi.fn(),
  get: vi.fn(),
  priceId: '8',
}));

vi.mock('@common/http/query-client', () => ({
  apiClient: {post: state.post, get: state.get},
}));
vi.mock('@common/http/errors/parsed-api-error', () => ({
  apiErrorStatusIs: (error: {status?: number}, status: number) => error?.status === status,
}));
vi.mock('@common/ui/landing-page/header/header', () => ({
  Header: () => <header data-slot="public-header">Shared Linket header</header>,
}));
vi.mock('@common/locale-switcher/locale-switcher', () => ({LocaleSwitcher: () => <span>English</span>}));
vi.mock('@common/menus/use-custom-menu', () => ({useCustomMenu: () => undefined}));
vi.mock('@common/menus/custom-menu', () => ({UnstyledCustomMenuItem: () => null}));
vi.mock('@common/seo/static-page-title', () => ({StaticPageTitle: () => null}));
vi.mock('@ui/utils/hooks/local-storage', () => ({removeFromLocalStorage: vi.fn()}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({billing: {chapa: {checkout_available: state.available}}}),
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message, values}: {message: string; values?: Record<string, string | number>}) =>
    Object.entries(values ?? {}).reduce((text, [key, value]) => text.replace(`:${key}`, String(value)), message),
}));
vi.mock('@ui/i18n/formatted-currency', () => ({
  FormattedCurrency: ({value, currency}: {value: number; currency: string}) => <span>{value} {currency}</span>,
}));
vi.mock('@common/ui/navigation/use-required-params', () => ({
  useRequiredParams: () => ({productId: '2', priceId: state.priceId}),
}));
vi.mock('@common/admin/subscriptions/products-queries', () => ({
  listProductsOptions: () => ({
    queryKey: ['checkout-test-products'],
    queryFn: async () => ({data: [{
      id: 2, name: 'Pro', system_key: 'pro', active: true, free: false,
      feature_list: ['Unlimited workspaces', 'Unlimited products'],
      pricing_features: ['Unlimited workspaces', 'Unlimited products'],
      prices: [
        {id: 8, amount: 500, currency: 'ETB', interval: 'month', interval_count: 1},
        {id: 9, amount: 6000, currency: 'ETB', interval: 'year', interval_count: 1},
      ],
    }]}),
  }),
}));

function mount(children: ReactNode, path = '/checkout/2/8') {
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Suspense fallback={<p>Loading</p>}>{children}</Suspense>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  state.available = true;
  state.priceId = '8';
  state.post.mockReset();
  state.get.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function LocationPath() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname + location.search}</span>;
}

test('old checkout URLs redirect to the pricing card without initiating payment', async () => {
  mount(<><Checkout /><LocationPath /></>);
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/pricing?product=2&price=8'));
  expect(state.post).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', {name: 'Pay'})).toBeNull();
});

test('payment action shows a recoverable stale-price error and unlocks the CTA', async () => {
  state.post.mockRejectedValue({status: 409});
  mount(<ChapaCheckoutForm productId="2" priceId="8" />);
  fireEvent.click(screen.getByRole('button', {name: 'Pay'}));
  expect((await screen.findByRole('alert')).textContent).toContain('The plan price has changed');
  expect(screen.getByRole('button', {name: 'Pay'})).toHaveProperty('disabled', false);
});

test('payment action displays a provider failure and allows retry', async () => {
  state.post.mockRejectedValue({status: 503});
  mount(<ChapaCheckoutForm productId="2" priceId="8" />);
  fireEvent.click(screen.getByRole('button', {name: 'Pay'}));
  expect((await screen.findByRole('alert')).textContent).toContain('Payments are temporarily unavailable');
  expect(screen.getByRole('button', {name: 'Pay'})).toHaveProperty('disabled', false);
});

test.each([
  ['paid', 'Subscription active'],
  ['failed', 'Payment not completed'],
  ['pending', 'Finalizing your payment'],
])('reports the verified API status %s without guessing success', async (status, heading) => {
  state.get.mockResolvedValue({data: {status}});
  mount(<ChapaReturn />, '/checkout/2/8/chapa/return?tx_ref=lk-test');
  await waitFor(() => expect(state.get).toHaveBeenCalledWith('/api/v1/billing/chapa/transactions/lk-test', expect.objectContaining({signal: expect.anything()})));
  expect(await screen.findByRole('heading', {name: heading})).toBeTruthy();
  expect(screen.getByRole('link', {name: 'View billing'}).getAttribute('href')).toBe('/account-settings/billing');
});

test('missing payment reference offers billing recovery without querying the API', async () => {
  mount(<ChapaReturn />, '/checkout/2/8/chapa/return');
  expect(await screen.findByRole('heading', {name: 'Payment status unavailable'})).toBeTruthy();
  expect(state.get).not.toHaveBeenCalled();
});
