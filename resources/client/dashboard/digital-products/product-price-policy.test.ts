import {describe, expect, test} from 'vitest';
import {useBootstrapDataStore} from '@ui/bootstrap-data/bootstrap-data-store';
import {
  formatEtbAmount,
  getProductPricePolicy,
  paidPriceError,
} from './product-price-policy';

describe('product price policy', () => {
  test('no bootstrap policy means no limits', () => {
    useBootstrapDataStore.setState({data: null} as never);
    expect(getProductPricePolicy()).toEqual({
      minPriceCents: null,
      maxPriceCents: null,
      freeProductsAllowed: true,
    });
    expect(paidPriceError(1000, getProductPricePolicy())).toBeNull();
    expect(paidPriceError(0, getProductPricePolicy())).toBe(
      'Enter an amount greater than ETB 0.',
    );
  });

  test('a bootstrapped minimum is enforced with the server wording', () => {
    useBootstrapDataStore.getState().mergeData({
      product_price_policy: {
        min_price_cents: 10000,
        max_price_cents: null,
        free_products_allowed: true,
      },
    });
    const policy = getProductPricePolicy();
    expect(policy.minPriceCents).toBe(10000);
    expect(paidPriceError(1000, policy)).toBe(
      'The price must be at least ETB 100.00.',
    );
    expect(paidPriceError(9999, policy)).toBe(
      'The price must be at least ETB 100.00.',
    );
    expect(paidPriceError(10000, policy)).toBeNull();
    expect(paidPriceError(10001, policy)).toBeNull();
    expect(formatEtbAmount(10000)).toBe('ETB 100.00');
    useBootstrapDataStore.setState({data: null} as never);
  });

  test('a bootstrapped maximum is enforced', () => {
    const policy = {
      minPriceCents: null,
      maxPriceCents: 50000,
      freeProductsAllowed: true,
    };
    expect(paidPriceError(50001, policy)).toBe(
      'The price may not be greater than ETB 500.00.',
    );
    expect(paidPriceError(50000, policy)).toBeNull();
  });

  test('non-finite and negative prices are invalid', () => {
    const policy = getProductPricePolicy();
    expect(paidPriceError(Number.NaN, policy)).toBe('Invalid price');
    expect(paidPriceError(-100, policy)).toBe('Invalid price');
  });
});
