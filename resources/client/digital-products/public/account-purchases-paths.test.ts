import {describe, expect, it} from 'vitest';
import {legacyPurchaseDestination, safePurchaseReturn, purchaseActionBase, purchaseLoginLocation} from './account-purchases-paths';

describe('account purchase navigation', () => {
  it('preserves an intended course and query through login', () => {
    expect(safePurchaseReturn('/account/purchases/courses/1/lessons/2?tab=overview')).toBe('/account/purchases/courses/1/lessons/2?tab=overview');
  });
  it.each(['https://example.com/account/purchases', '//example.com/account/purchases', '/account/purchases/../../dashboard', '/account-settings', '/myportal/messages'])('rejects unrelated or external redirects: %s', target => {
    expect(safePurchaseReturn(target)).toBeNull();
  });
  it('encodes only a validated purchase return in the login query', () => {
    const result = new URL(purchaseLoginLocation('/account/purchases?section=orders'), 'https://link.et');
    expect(result.pathname).toBe('/login');
    expect(result.searchParams.get('return_to')).toBe('/account/purchases?section=orders');
    expect(purchaseLoginLocation('https://other.example/account/purchases')).toBe('/login');
  });
  it('maps legacy library and detail links while retaining the query', () => {
    expect(legacyPurchaseDestination(new URL('https://link.et/myportal?section=orders'))).toBe('/account/purchases?section=orders');
    expect(legacyPurchaseDestination(new URL('https://link.et/myportal/downloads/abc?lang=am'))).toBe('/account/purchases/downloads/abc?lang=am');
  });
  it('leaves explicit guest recovery and Following intact', () => {
    expect(legacyPurchaseDestination(new URL('https://link.et/myportal?recovery=1'))).toBeNull();
    expect(legacyPurchaseDestination(new URL('https://link.et/myportal?section=following'))).toBeNull();
  });
  it('separates account actions from guest recovery endpoints', () => {
    expect(purchaseActionBase(true)).toBe('/api/v1/account/purchases');
    expect(purchaseActionBase(false)).toBe('/api/v1/public/my-portal/purchases');
  });
});
