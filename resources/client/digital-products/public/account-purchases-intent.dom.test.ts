/** @vitest-environment jsdom */
import {afterEach, expect, test} from 'vitest';
import {
  clearPurchaseReturn, isAccountPurchaseSurface, isPurchaseReceiptPath, purchasePageHref,
  readPurchaseReturn, rememberPurchaseReturn,
} from './account-purchases-paths';

afterEach(() => {
  clearPurchaseReturn();
  window.history.replaceState({}, '', '/');
});

test('stores only a safe purchase intent and clears it on success', () => {
  rememberPurchaseReturn('/account/purchases/courses/7?tab=overview');
  expect(readPurchaseReturn()).toBe('/account/purchases/courses/7?tab=overview');
  rememberPurchaseReturn('https://external.example/account/purchases');
  expect(readPurchaseReturn()).toBe('/account/purchases/courses/7?tab=overview');
  clearPurchaseReturn();
  expect(readPurchaseReturn()).toBeNull();
});

test('recognizes only valid receipt paths', () => {
  expect(isPurchaseReceiptPath('/account/purchases/orders/a3f4-05/receipt')).toBe(true);
  expect(isPurchaseReceiptPath('/account/purchases')).toBe(false);
  expect(isPurchaseReceiptPath('https://external.example/account/purchases/orders/a3f4-05/receipt')).toBe(false);
});

test('builds account links and preserves explicit legacy recovery links independently', () => {
  window.history.replaceState({}, '', '/account/purchases?section=orders');
  expect(isAccountPurchaseSurface()).toBe(true);
  expect(purchasePageHref('/myportal/downloads/order')).toBe('/account/purchases/downloads/order');
  expect(purchasePageHref('/myportal?section=following')).toBe('/myportal?section=following');
  window.history.replaceState({}, '', '/myportal?recovery=1');
  expect(isAccountPurchaseSurface()).toBe(false);
  expect(purchasePageHref('/myportal/audio/order?lang=am#track')).toBe('/myportal/audio/order?lang=am&recovery=1#track');
  window.history.replaceState({}, '', '/myportal');
  expect(purchasePageHref('/myportal/audio/order')).toBe('/myportal/audio/order');
});
