import {Product} from '@app/gen/schemas/product';

export type UpsellBillingCycle = 'monthly' | 'yearly';

type Price = NonNullable<Product['prices']>[number];

export function findBestPrice(
  token: UpsellBillingCycle,
  prices: Price[],
): Price | undefined {
  if (token === 'monthly') {
    const match = findMonthlyPrice(prices);
    if (match) return match;
  }

  if (token === 'yearly') {
    const match = findYearlyPrice(prices);
    if (match) return match;
  }

  return prices[0];
}

function findYearlyPrice(prices: Price[]) {
  return prices.find(price => {
    if (price.interval === 'month' && price.interval_count >= 12) {
      return price;
    }
    if (price.interval === 'year' && price.interval_count >= 1) {
      return price;
    }
  });
}

function findMonthlyPrice(prices: Price[]) {
  // Prefer the actual one-month price even when the annual record is
  // returned first (annual prices can also use interval="month").
  const oneMonth = prices.find(
    price => price.interval === 'month' && price.interval_count === 1,
  );
  if (oneMonth) return oneMonth;

  return prices.find(price => {
    if (price.interval === 'day' && price.interval_count >= 30) {
      return price;
    }
    if (price.interval === 'month' && price.interval_count >= 1) {
      return price;
    }
  });
}

type ChapaPricingProduct = Product & {
  chapa_monthly_price_id?: number | null;
  chapa_annual_price_id?: number | null;
};

export function findPlanPrice(cycle: UpsellBillingCycle, product: ChapaPricingProduct): Price | undefined {
  const prices = product.prices ?? [];
  if (product.system_key !== 'pro') return findBestPrice(cycle, prices);

  const id = cycle === 'yearly' ? product.chapa_annual_price_id : product.chapa_monthly_price_id;
  const supported = prices.filter(price => price.currency.toUpperCase() === 'ETB' && price.amount > 0 &&
    (cycle === 'yearly' ? isOneYearPrice(price) : price.interval === 'month' && price.interval_count === 1));
  // Older bootstrap payloads may omit the monthly ID, but an annual offer
  // must always be explicitly published by the server.
  if (cycle === 'monthly' && id === undefined) return supported[0];
  return supported.find(price => price.id === id);
}

export function isOneYearPrice(price: Price): boolean {
  return (price.interval === 'year' && price.interval_count === 1) ||
    (price.interval === 'month' && price.interval_count === 12);
}

export function hasBillingCycleChoice(product: Product): boolean {
  if (!product.active || product.hidden || product.free) return false;
  const monthly = findPlanPrice('monthly', product);
  const annual = findPlanPrice('yearly', product);
  return Boolean(monthly && annual && monthly.id !== annual.id &&
    monthly.currency.toUpperCase() === 'ETB' && annual.currency.toUpperCase() === 'ETB' &&
    ((monthly.interval === 'month' && monthly.interval_count === 1) ||
      (monthly.interval === 'day' && monthly.interval_count >= 30)) &&
    isOneYearPrice(annual));
}
