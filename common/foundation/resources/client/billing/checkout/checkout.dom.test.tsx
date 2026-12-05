/** @vitest-environment jsdom */
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {Suspense, type ReactNode} from 'react';
import {MemoryRouter} from 'react-router';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {Component as Checkout} from './checkout';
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

test('shows the shared header, actual payable price and supported plan benefits', async () => {
  mount(<Checkout />);
  expect(await screen.findByRole('heading', {name: 'Upgrade to Pro'})).toBeTruthy();
  expect(screen.getByText('Shared Linket header')).toBeTruthy();
  expect(screen.getByRole('heading', {name: 'Pro', exact: true})).toBeTruthy();
  expect(screen.getAllByText('500 ETB')).toHaveLength(1);
  expect(screen.getByText('Amount due today')).toBeTruthy();
  expect(screen.queryByText('Payment method')).toBeNull();
  expect(screen.queryByText('Chapa')).toBeNull();
  expect(screen.queryByText('Order summary')).toBeNull();
  expect(screen.getAllByRole('button', {name: 'Pay'})).toHaveLength(1);
  expect(screen.getByText('Unlimited products')).toBeTruthy();
  expect(screen.queryByText('Unlimited workspaces')).toBeNull();
  expect(screen.getByRole('button', {name: 'Pay'})).toBeTruthy();
});

test('keeps the plan visible and disables payment if the provider is unavailable', async () => {
  state.available = false;
  mount(<Checkout />);
  expect((await screen.findByRole('alert')).textContent).toContain('Payments are temporarily unavailable');
  expect(screen.getByRole('heading', {name: 'Pro', exact: true})).toBeTruthy();
  const button = screen.getByRole('button', {name: 'Pay'});
  expect(button).toHaveProperty('disabled', true);
  expect(button.getAttribute('aria-describedby')).toBe('checkout-payment-status');
  fireEvent.click(button);
  expect(state.post).not.toHaveBeenCalled();
});

test('does not offer an unsupported annual Pro price', async () => {
  state.priceId = '9';
  mount(<Checkout />);
  expect((await screen.findByRole('alert')).textContent).toContain('This plan price is not supported');
  expect(screen.getByRole('button', {name: 'Pay'})).toHaveProperty('disabled', true);
  expect(state.post).not.toHaveBeenCalled();
});

test('starts the selected checkout once, locks the CTA and redirects to the hosted payment', async () => {
  const assign = vi.fn();
  vi.stubGlobal('location', {...window.location, assign});
  let resolve!: (value: {data: {checkout_url: string}}) => void;
  state.post.mockReturnValue(new Promise(r => {resolve = r;}));
  mount(<Checkout />);
  const button = await screen.findByRole('button', {name: 'Pay'});
  fireEvent.click(button);
  fireEvent.click(button);
  expect(state.post).toHaveBeenCalledTimes(1);
  expect(state.post).toHaveBeenCalledWith('/api/v1/billing/chapa/checkout', {product_id: 2, price_id: 8});
  expect(button).toHaveProperty('disabled', true);
  resolve({data: {checkout_url: 'https://checkout.chapa.global/test'}});
  await waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.chapa.global/test'));
});

test('shows a recoverable stale-price error and unlocks the CTA', async () => {
  state.post.mockRejectedValue({status: 409});
  mount(<Checkout />);
  fireEvent.click(await screen.findByRole('button', {name: 'Pay'}));
  expect((await screen.findByRole('alert')).textContent).toContain('The plan price has changed');
  expect(screen.getByRole('button', {name: 'Pay'})).toHaveProperty('disabled', false);
});

test('displays a concise provider failure without removing the plan or blocking retry', async () => {
  state.post.mockRejectedValue({status: 503});
  mount(<Checkout />);
  fireEvent.click(await screen.findByRole('button', {name: 'Pay'}));
  expect((await screen.findByRole('alert')).textContent).toContain('Payments are temporarily unavailable');
  expect(screen.getByRole('heading', {name: 'Pro', exact: true})).toBeTruthy();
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
