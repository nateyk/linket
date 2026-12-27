import {LandingPagePricing} from './landing-page-pricing';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, it, vi} from 'vitest';

const state = vi.hoisted(() => ({isError: false}));
vi.mock('@tanstack/react-query', () => ({useQuery: () => ({data: undefined, isError: state.isError})}));
vi.mock('@common/admin/subscriptions/products-queries', () => ({listProductsOptions: () => ({queryKey: ['products']})}));
vi.mock('@common/billing/pricing-table/billing-cycle-radio', () => ({BillingCycleRadio: () => null}));
vi.mock('@common/billing/pricing-table/pricing-table', () => ({PricingTable: () => null}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));

it('keeps the pricing section and a working pricing link visible while data loads or fails', () => {
  const config = {name: 'pricing', title: 'Plans'} as const;
  const loading = renderToStaticMarkup(<LandingPagePricing config={config} />);
  expect(loading).toContain('id="pricing-section"');
  expect(loading).toContain('Loading pricing');
  expect(loading).toContain('href="/pricing"');
  state.isError = true;
  try {
    const failed = renderToStaticMarkup(<LandingPagePricing config={config} />);
    expect(failed).toContain('Pricing is temporarily unavailable.');
    expect(failed).toContain('href="/pricing"');
  } finally {
    state.isError = false;
  }
});
