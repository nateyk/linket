import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';

export type ProductPricePolicy = {
  minPriceCents: number | null;
  maxPriceCents: number | null;
  freeProductsAllowed: boolean;
};

/**
 * Canonical price policy from bootstrap data
 * (App\Storefront\ProductSettings::forFrontend, via AppBootstrapData
 * `product_price_policy`). A missing key or a null limit means "no
 * limit" — never ETB 0. This is the single source of truth for the
 * price hint and the client-side save guard; the server enforces the
 * same policy in ProductSettings::enforcePricePolicy().
 */
export function getProductPricePolicy(): ProductPricePolicy {
  const policy = getBootstrapData()?.product_price_policy;
  return {
    minPriceCents: policy?.min_price_cents ?? null,
    maxPriceCents: policy?.max_price_cents ?? null,
    freeProductsAllowed: policy?.free_products_allowed ?? true,
  };
}

export function formatEtbAmount(cents: number): string {
  return `ETB ${(cents / 100).toFixed(2)}`;
}

/**
 * Client-side price failure for a paid product. Wording mirrors the
 * server 422 messages in ProductSettings::enforcePricePolicy() exactly,
 * so the seller sees the same rule before the round-trip as after it.
 * Returns null when the price passes.
 */
export function paidPriceError(
  priceCents: number,
  policy: ProductPricePolicy,
): string | null {
  if (!Number.isFinite(priceCents) || priceCents < 0) {
    return 'Invalid price';
  }
  if (priceCents <= 0) {
    return policy.minPriceCents !== null
      ? `The price must be at least ${formatEtbAmount(policy.minPriceCents)}.`
      : 'Enter an amount greater than ETB 0.';
  }
  if (
    policy.minPriceCents !== null &&
    priceCents < policy.minPriceCents
  ) {
    return `The price must be at least ${formatEtbAmount(policy.minPriceCents)}.`;
  }
  if (
    policy.maxPriceCents !== null &&
    priceCents > policy.maxPriceCents
  ) {
    return `The price may not be greater than ${formatEtbAmount(policy.maxPriceCents)}.`;
  }
  return null;
}
