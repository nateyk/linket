/**
 * @vitest-environment jsdom
 *
 * Regression coverage for the public pricing page's real checkout and billing
 * states. These intentionally use the production pricing components.
 */
import type {Product} from '@app/gen/schemas/product';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {useState} from 'react';
import {BillingCycleRadio} from './billing-cycle-radio';
import {findBestPrice} from './find-best-price';
import {PricingTable} from './pricing-table';
import {UpsellLabel} from './upsell-label';

const state = vi.hoisted(() => ({
  isLoggedIn: false,
  isSubscribed: false,
  navigate: vi.fn(),
  saveSelection: vi.fn(),
  post: vi.fn(),
  available: true,
}));

vi.mock('@common/http/query-client', () => ({apiClient: {post: state.post}}));
vi.mock('@common/http/errors/parsed-api-error', () => ({apiErrorStatusIs: (error: {status?: number}, status: number) => error?.status === status}));
vi.mock('@ui/settings/use-settings', () => ({useSettings: () => ({billing: {chapa: {checkout_available: state.available}}})}));

vi.mock('@common/auth/use-auth', () => ({
  useAuth: () => ({
    isLoggedIn: state.isLoggedIn,
    isSubscribed: state.isSubscribed,
  }),
}));
vi.mock('react-router', () => ({
  useNavigate: () => state.navigate,
}));
vi.mock('@ui/utils/hooks/local-storage', () => ({
  setInLocalStorage: state.saveSelection,
}));

type Price = NonNullable<Product['prices']>[number];

function makePrice(overrides: Partial<Price> = {}): Price {
  return {
    id: 8,
    amount: 700,
    currency: 'ETB',
    interval: 'month',
    interval_count: 1,
    subscriptions_count: null,
    stripe_id: null,
    paypal_id: null,
    ...overrides,
  };
}

function makePlan(overrides: Partial<Product> = {}): Product {
  return {
    id: 1,
    name: 'Free',
    description: null,
    uuid: 'free',
    feature_list: [],
    position: 0,
    recommended: false,
    free: true,
    is_default: true,
    active: true,
    hidden: false,
    trial_period_days: 0,
    storefront_benefits: {free_verified_sales: 15},
    pricing_features: [],
    created_at: null,
    ...overrides,
  };
}

function proPlan(overrides: Partial<Product> = {}): Product {
  return makePlan({
    id: 2,
    name: 'Pro',
    uuid: 'pro',
    free: false,
    is_default: false,
    recommended: true,
    prices: [makePrice()],
    ...overrides,
  });
}

beforeEach(() => {
  state.isLoggedIn = false;
  state.isSubscribed = false;
  state.navigate.mockClear();
  state.saveSelection.mockClear();
  state.post.mockReset();
  state.available = true;
});

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test('only visible tiers render with accessible headings and a recommendation badge', () => {
  render(
    <PricingTable
      selectedCycle="monthly"
      products={[
        makePlan({description: 'Start selling for free'}),
        proPlan({description: 'More features for growing creators'}),
        proPlan({id: 3, name: 'Hidden', hidden: true, recommended: false}),
      ]}
    />,
  );

  expect(screen.getByRole('heading', {name: 'Free', level: 2})).toBeTruthy();
  expect(screen.getByRole('heading', {name: 'Pro', level: 2})).toBeTruthy();
  expect(screen.queryByText('Hidden')).toBeNull();
  expect(screen.getByText('Start selling for free')).toBeTruthy();
  expect(screen.getByText('More features for growing creators')).toBeTruthy();
  expect(screen.getAllByText('Most popular')).toHaveLength(1);
  expect(screen.queryByText('Secure digital product payments via Chapa.')).toBeNull();
});

test('guest Free CTA registers without recording a nonexistent price', () => {
  render(<PricingTable selectedCycle="monthly" products={[makePlan()]} />);

  fireEvent.click(screen.getByRole('button', {name: 'Get started'}));

  expect(state.navigate).toHaveBeenCalledWith('/register?redirectFrom=pricing');
  expect(state.saveSelection).not.toHaveBeenCalled();
  expect(state.post).not.toHaveBeenCalled();
});

test('guest paid CTA retains the selected plan and price for onboarding', () => {
  render(<PricingTable selectedCycle="monthly" products={[proPlan()]} />);

  fireEvent.click(screen.getByRole('button', {name: 'Get Pro'}));

  expect(state.saveSelection).toHaveBeenCalledWith('be.onboarding.selected', {
    productId: 2,
    priceId: 8,
  });
  expect(state.navigate).toHaveBeenCalledWith('/register?redirectFrom=pricing');
});

test('paid trial is labeled from the configured plan duration', () => {
  render(
    <PricingTable
      selectedCycle="monthly"
      products={[proPlan({trial_period_days: 7})]}
    />,
  );
  expect(screen.getByRole('button', {name: /free 7 day trial/i})).toBeTruthy();
});

test('signed-in free users see a disabled current-plan action', () => {
  state.isLoggedIn = true;

  render(<PricingTable selectedCycle="monthly" products={[makePlan()]} />);

  const button = screen.getByRole('button', {name: 'Current plan'});
  expect(button.hasAttribute('disabled')).toBe(true);
  fireEvent.click(button);
  expect(state.navigate).not.toHaveBeenCalled();
});

test('signed-in subscribers do not see the Free tier as their current plan', () => {
  state.isLoggedIn = true;
  state.isSubscribed = true;
  render(<PricingTable selectedCycle="monthly" products={[makePlan()]} />);
  expect(screen.getByRole('button', {name: 'Free plan'})).toBeTruthy();
  expect(screen.queryByRole('button', {name: 'Current plan'})).toBeNull();
});

test('signed-in creators check out directly with the configured product and price', async () => {
  state.isLoggedIn = true;

  state.post.mockRejectedValue({status: 503});
  render(<PricingTable selectedCycle="monthly" products={[proPlan()]} />);
  fireEvent.click(screen.getByRole('button', {name: 'Get Pro'}));

  expect(state.post).toHaveBeenCalledWith('/api/v1/billing/chapa/checkout', {product_id: 2, price_id: 8});
  expect(state.navigate).not.toHaveBeenCalled();
  expect(state.saveSelection).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
});

test('subscribers use change-plan confirmation, not a new checkout', () => {
  state.isLoggedIn = true;
  state.isSubscribed = true;

  render(<PricingTable selectedCycle="monthly" products={[proPlan()]} />);
  fireEvent.click(screen.getByRole('button', {name: 'Manage plan'}));

  expect(state.navigate).toHaveBeenCalledWith('/change-plan/2/8/confirm');
});

test('a paid plan without a price cannot navigate to an undefined checkout ID', () => {
  state.isLoggedIn = true;
  render(<PricingTable selectedCycle="monthly" products={[proPlan({prices: []})]} />);

  const button = screen.getByRole('button', {name: 'Get Pro'});
  expect(button.hasAttribute('disabled')).toBe(true);
  fireEvent.click(button);
  expect(state.navigate).not.toHaveBeenCalled();
});

test('annual pricing uses its actual price record, label, and direct checkout request', () => {
  state.isLoggedIn = true;
  const annual = makePrice({id: 21, amount: 7000, interval: 'year'});
  state.post.mockReturnValue(new Promise(() => {}));
  render(
    <PricingTable
      selectedCycle="yearly"
      products={[proPlan({prices: [makePrice(), annual]})]}
    />,
  );

  expect(screen.getByText('Billed annually')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Get Pro'}));
  expect(state.post).toHaveBeenCalledWith('/api/v1/billing/chapa/checkout', {product_id: 2, price_id: 21});
  expect(state.navigate).not.toHaveBeenCalled();
});

test('a twelve-month price is labeled as annually billed', () => {
  render(
    <PricingTable
      selectedCycle="yearly"
      products={[proPlan({prices: [
        makePrice(),
        makePrice({id: 22, amount: 6000, interval_count: 12}),
      ]})]}
    />,
  );
  expect(screen.getByText('Billed annually')).toBeTruthy();
});

test('annual selection does not falsely label a monthly-only price', () => {
  render(<PricingTable selectedCycle="yearly" products={[proPlan()]} />);
  expect(screen.queryByText('Billed annually')).toBeNull();
});

test('billing selector exposes real radio controls and reports selected billing cycle', () => {
  const onChange = vi.fn();
  render(
    <BillingCycleRadio
      selectedCycle="monthly"
      onChange={onChange}
      products={[proPlan({prices: [
        makePrice(),
        makePrice({id: 21, amount: 7000, interval: 'year'}),
      ]})]}
    />,
  );

  const monthly = screen.getByRole('radio', {name: 'Monthly'});
  const annual = screen.getByRole('radio', {name: 'Annual'});
  expect(monthly.getAttribute('value')).toBe('monthly');
  expect(annual.getAttribute('value')).toBe('yearly');
  expect(screen.getByText('Save up to 17%')).toBeTruthy();
  fireEvent.click(annual);
  expect(onChange).toHaveBeenCalledWith('yearly');
});

test('monthly pricing prefers one-month records over annual records in API order', () => {
  const annual = makePrice({id: 21, amount: 6000, interval_count: 12});
  const monthly = makePrice();
  expect(findBestPrice('monthly', [annual, monthly])?.id).toBe(8);
  expect(findBestPrice('yearly', [annual, monthly])?.id).toBe(21);
});

test('pricing finder handles day-based pricing, empty lists and fallback records', () => {
  const thirtyDay = makePrice({id: 30, interval: 'day', interval_count: 30});
  expect(findBestPrice('monthly', [thirtyDay])?.id).toBe(30);
  expect(findBestPrice('yearly', [thirtyDay])?.id).toBe(30);
  expect(findBestPrice('monthly', [])).toBeUndefined();
  expect(findBestPrice('yearly', [])).toBeUndefined();
});

test('annual savings supports year and twelve-month billing intervals', () => {
  render(
    <UpsellLabel
      products={[
        proPlan({id: 2, prices: [
          makePrice(),
          makePrice({id: 21, amount: 7000, interval: 'year'}),
        ]}),
        proPlan({id: 3, prices: [
          makePrice({id: 32, amount: 100}),
          makePrice({id: 33, amount: 600, interval_count: 12}),
        ]}),
      ]}
    />,
  );

  expect(screen.getByText('Save up to 50%')).toBeTruthy();
});

test('annual savings supports thirty-day monthly equivalents', () => {
  render(
    <UpsellLabel
      products={[proPlan({prices: [
        makePrice({id: 30, amount: 700, interval: 'day', interval_count: 30}),
        makePrice({id: 31, amount: 7000, interval: 'year'}),
      ]})]}
    />,
  );

  expect(screen.getByText('Save up to 17%')).toBeTruthy();
});

test('savings are omitted if no real monthly/annual pair is available', () => {
  render(
    <UpsellLabel
      products={[
        makePlan(),
        proPlan({id: 3, hidden: true, prices: [
          makePrice(),
          makePrice({id: 31, amount: 100, interval: 'year'}),
        ]}),
        proPlan({id: 4, prices: [makePrice()]}),
      ]}
    />,
  );
  expect(screen.queryByText(/Save up to/)).toBeNull();
});

test('savings are omitted across different currencies or zero-value monthly fees', () => {
  render(
    <UpsellLabel
      products={[
        proPlan({id: 2, prices: [
          makePrice({amount: 700, currency: 'ETB'}),
          makePrice({id: 21, amount: 7000, currency: 'USD', interval: 'year'}),
        ]}),
        proPlan({id: 3, prices: [
          makePrice({id: 31, amount: 0}),
          makePrice({id: 32, amount: 100, interval: 'year'}),
        ]}),
      ]}
    />,
  );
  expect(screen.queryByText(/Save up to/)).toBeNull();
});

test('equal or more expensive annual prices are never advertised as a discount', () => {
  render(
    <UpsellLabel
      products={[
        proPlan({id: 2, prices: [
          makePrice(),
          makePrice({id: 21, amount: 8400, interval: 'year'}),
        ]}),
        proPlan({id: 3, prices: [
          makePrice({id: 31, amount: 700}),
          makePrice({id: 32, amount: 12000, interval: 'year'}),
        ]}),
      ]}
    />,
  );
  expect(screen.queryByText(/Save up to/)).toBeNull();
});


test('landing pricing uses unified cards with an early action and backend plan features', () => {
  const {container} = render(
    <PricingTable
      layout="landing"
      selectedCycle="monthly"
      products={[
        makePlan({feature_list: ['A creator storefront']}),
        proPlan({
          description: 'For creators who need more tools',
          feature_list: ['Advanced creator tools', 'Custom storefront options'],
        }),
      ]}
    />,
  );

  expect(container.querySelector('[data-pricing-layout="landing"]')).toBeTruthy();
  const freeCard = screen.getByRole('heading', {name: 'Free', level: 3}).closest('[data-slot="card"]');
  const proCard = screen.getByRole('heading', {name: 'Pro', level: 3}).closest('[data-slot="card"]');
  expect(freeCard).toBeTruthy();
  expect(proCard).toBeTruthy();
  expect(freeCard?.className).toContain('rounded-card');
  expect(proCard?.className).toContain('rounded-card');
  expect(proCard?.className).toContain('border-primary/60');
  expect(proCard?.querySelector('[data-slot="card-header"]')?.className).toContain('bg-primary/5');
  expect(container.querySelector('[data-pricing-layout="landing"]')?.className).toContain('lg:gap-6');
  expect(screen.getByText('Most popular')).toBeTruthy();
  expect(screen.getByText('A creator storefront')).toBeTruthy();
  expect(screen.getByText('Advanced creator tools')).toBeTruthy();
  expect(screen.getByText('Custom storefront options')).toBeTruthy();
  expect(proCard?.textContent?.indexOf('Get Pro')).toBeLessThan(
    proCard?.textContent?.indexOf("What's included") ?? 0,
  );
  expect(proCard?.querySelector('[data-slot="card-footer"]')).toBeNull();
  expect(freeCard?.querySelector('[data-slot="card-footer"]')).toBeNull();
});

test('landing pricing CTA still preserves the paid plan during guest registration', () => {
  render(
    <PricingTable layout="landing" selectedCycle="monthly" products={[proPlan()]} />,
  );

  fireEvent.click(screen.getByRole('button', {name: 'Get Pro'}));
  expect(state.saveSelection).toHaveBeenCalledWith('be.onboarding.selected', {
    productId: 2,
    priceId: 8,
  });
  expect(state.navigate).toHaveBeenCalledWith('/register?redirectFrom=pricing');
});

test('landing pricing does not offer nonexistent paid prices or checkout routes', () => {
  const {container} = render(
    <PricingTable
      layout="landing"
      selectedCycle="monthly"
      products={[makePlan(), proPlan({prices: []})]}
    />,
  );

  expect(screen.getByText('Price unavailable')).toBeTruthy();
  const unavailableCard = screen.getByRole('heading', {name: 'Pro', level: 3}).closest('[data-slot="card"]');
  const proButton = unavailableCard?.querySelector('button');
  expect(proButton?.hasAttribute('disabled')).toBe(true);
  fireEvent.click(proButton!);
  expect(state.navigate).not.toHaveBeenCalled();
  expect(state.saveSelection).not.toHaveBeenCalled();
  expect(container.querySelector('[data-pricing-layout="landing"]')).toBeTruthy();
});

test('landing yearly pricing preserves the selected annual checkout record', () => {
  state.isLoggedIn = true;
  const annual = makePrice({id: 21, amount: 7000, interval: 'year'});
  state.post.mockReturnValue(new Promise(() => {}));
  render(
    <PricingTable
      layout="landing"
      selectedCycle="yearly"
      products={[proPlan({prices: [makePrice(), annual]})]}
    />,
  );

  expect(screen.getByText('Billed annually')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Get Pro'}));
  expect(state.post).toHaveBeenCalledWith('/api/v1/billing/chapa/checkout', {product_id: 2, price_id: 21});
  expect(state.navigate).not.toHaveBeenCalled();
});

test('standard pricing uses the same price-first layout and independent cards', () => {
  const {container} = render(
    <PricingTable selectedCycle="monthly" products={[makePlan()]} />,
  );
  expect(container.querySelector('[data-pricing-layout="standard"]')).toBeTruthy();
  expect(container.querySelector('[data-slot="card-footer"]')).toBeNull();
  expect(container.querySelector('[data-slot="card-header"] button')).toBeTruthy();
  expect(screen.queryByText('Price unavailable')).toBeNull();
});

test('direct pricing action prevents duplicate submissions and redirects to Chapa', async () => {
  state.isLoggedIn = true;
  const assign = vi.fn();
  vi.stubGlobal('location', {...window.location, assign});
  let resolve!: (value: {data: {checkout_url: string}}) => void;
  state.post.mockReturnValue(new Promise(r => {resolve = r;}));
  render(<PricingTable selectedCycle="monthly" products={[proPlan()]} />);
  const button = screen.getByRole('button', {name: 'Get Pro'});
  fireEvent.click(button);
  fireEvent.click(button);
  expect(state.post).toHaveBeenCalledTimes(1);
  expect(button).toHaveProperty('disabled', true);
  resolve({data: {checkout_url: 'https://checkout.chapa.global/test'}});
  await waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.chapa.global/test'));
});

test('paused checkout disables the pricing card action without sending a request', () => {
  state.isLoggedIn = true;
  state.available = false;
  render(<PricingTable selectedCycle="monthly" products={[proPlan()]} />);
  const button = screen.getByRole('button', {name: 'Get Pro'});
  expect(button).toHaveProperty('disabled', true);
  expect(screen.getByRole('alert').textContent).toContain('Payments are temporarily unavailable');
  fireEvent.click(button);
  expect(state.post).not.toHaveBeenCalled();
});

test('unsupported annual Pro price cannot initiate payment from the pricing card', () => {
  state.isLoggedIn = true;
  render(<PricingTable selectedCycle="yearly" products={[proPlan({
    system_key: 'pro',
    prices: [makePrice({id: 21, interval: 'year'})],
  })]} />);
  const button = screen.getByRole('button', {name: 'Get Pro'});
  expect(button).toHaveProperty('disabled', true);
  expect(screen.getByText('Price unavailable')).toBeTruthy();
  fireEvent.click(button);
  expect(state.post).not.toHaveBeenCalled();
});

test('monthly-only Pro plans hide a misleading annual billing toggle', () => {
  const {container} = render(<BillingCycleRadio selectedCycle="monthly" onChange={vi.fn()} products={[proPlan({system_key: 'pro'})]} />);
  expect(screen.queryByRole('radio', {name: 'Annual'})).toBeNull();
  expect(container.textContent).toBe('');
});

test('pricing keeps real benefits and never advertises disabled workspaces', () => {
  render(<PricingTable selectedCycle="monthly" products={[proPlan({
    pricing_features: ['Unlimited products', 'Unlimited workspaces'],
  })]} />);
  expect(screen.getByText('Unlimited products')).toBeTruthy();
  expect(screen.queryByText('Unlimited workspaces')).toBeNull();
  expect(screen.getByRole('list')).toBeTruthy();
});

test('only Pro has a decorative branded beam and accessible Get Pro action', () => {
  state.isLoggedIn = true;
  const {container} = render(<PricingTable selectedCycle="monthly" products={[makePlan(), proPlan()]} />);
  const card = screen.getByRole('heading', {name: 'Pro'}).closest('[data-slot="card"]');
  const free = screen.getByRole('heading', {name: 'Free'}).closest('[data-slot="card"]');
  expect(free?.querySelector('[data-pro-beam]')).toBeNull();
  expect(container.querySelectorAll('[data-pro-beam="card"]')).toHaveLength(1);
  expect(card?.querySelector('[data-pro-beam="card"]')?.getAttribute('aria-hidden')).toBe('true');
  const action = screen.getByRole('button', {name: 'Get Pro'});
  expect(action.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  expect(action.parentElement?.querySelector('[data-pro-beam="button"]')).toBeTruthy();
  for (const beam of container.querySelectorAll('[data-pro-beam]')) {
    const rotor = beam.querySelector('[data-pro-beam-rotor]');
    expect(rotor?.className).toContain('[animation-iteration-count:infinite]');
    expect(rotor?.className).not.toContain('[animation-iteration-count:1]');
    expect(rotor?.className).toContain('motion-reduce:animate-none');
    expect(rotor?.parentElement?.className).toContain('w-[max(150cqw,150cqh)]');
    expect(beam.className).toContain('[container-type:size]');
  }
});

test('configured Pro annual switch selects the published price and charges the full annual amount', async () => {
  state.isLoggedIn = true;
  state.post.mockRejectedValue({status: 503});
  const product = {
    ...proPlan({system_key: 'pro', prices: [
      makePrice({id: 7, amount: 400}),
      makePrice({id: 8, amount: 500}),
      makePrice({id: 20, amount: 3500, interval: 'year'}),
      makePrice({id: 21, amount: 5000, interval_count: 12}),
    ]}),
    chapa_monthly_price_id: 8,
    chapa_annual_price_id: 21,
  };
  function Pricing() {
    const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
    return <>
      <BillingCycleRadio selectedCycle={cycle} onChange={setCycle} products={[product]} />
      <PricingTable selectedCycle={cycle} products={[product]} />
    </>;
  }
  render(<Pricing />);
  const monthly = screen.getByRole('radio', {name: 'Monthly'});
  const annual = screen.getByRole('radio', {name: 'Annual'});
  expect(monthly).toHaveProperty('checked', true);
  expect(screen.getByText('Save up to 17%')).toBeTruthy();
  fireEvent.click(annual);
  expect(annual).toHaveProperty('checked', true);
  expect(screen.getByText('Billed annually')).toBeTruthy();
  expect(screen.getByText(/5,?000/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Get Pro'}));
  expect(state.post).toHaveBeenLastCalledWith('/api/v1/billing/chapa/checkout', {product_id: 2, price_id: 21});
  await waitFor(() => expect(screen.getByRole('button', {name: 'Get Pro'})).toHaveProperty('disabled', false));
  fireEvent.click(monthly);
  expect(monthly).toHaveProperty('checked', true);
  expect(screen.queryByText('Billed annually')).toBeNull();
  fireEvent.click(screen.getByRole('button', {name: 'Get Pro'}));
  expect(state.post).toHaveBeenLastCalledWith('/api/v1/billing/chapa/checkout', {product_id: 2, price_id: 8});
  await waitFor(() => expect(screen.getByRole('button', {name: 'Get Pro'})).toHaveProperty('disabled', false));
});


test('landing pricing reserves an annual note row for Free without inventing annual billing', () => {
  render(
    <PricingTable
      layout="landing"
      selectedCycle="yearly"
      products={[makePlan(), proPlan({prices: [makePrice({id: 21, interval: 'year'})]})]}
    />,
  );

  const free = screen.getByRole('heading', {name: 'Free'}).closest('[data-slot="card"]');
  const pro = screen.getByRole('heading', {name: 'Pro'}).closest('[data-slot="card"]');
  expect(free?.querySelector('[data-slot="card-description"]')?.className).toContain('md:min-h-10');
  expect(free?.querySelector('span[aria-hidden="true"].h-5')).toBeTruthy();
  expect(free?.textContent).not.toContain('Billed annually');
  expect(pro?.textContent).toContain('Billed annually');
});
