import {describe, expect, test, vi} from 'vitest';
import type {BootstrapData} from '@ui/bootstrap-data/bootstrap-data';
import {isPublicBuyerEntry, loadPublicBuyerRoute} from './public-buyer-entry';

function boot(loaders: unknown, user: unknown = null, base = '/') {
  return {loaders, user, settings: {html_base_uri: base}} as Pick<BootstrapData, 'user' | 'loaders' | 'settings'>;
}
const store = {linkeablePage: {data: {model_type: 'biolink'}}};
const product = {digitalProductPage: {data: {}}};
const service = {servicePage: {data: {}}};

describe('public buyer entry routing boundary', () => {
  test('only selects server-resolved literal public paths', () => {
    expect(isPublicBuyerEntry('/MyStore', '?section=services', boot(store), false)).toBe(true);
    expect(isPublicBuyerEntry('/MyStore/products/7', '', boot(product), false)).toBe(true);
    expect(isPublicBuyerEntry('/MyStore/services/logo-design', '', boot(service), false)).toBe(true);
    expect(isPublicBuyerEntry('/MyStore/products/7/', '', boot(product), false)).toBe(true);
    for (const path of ['/', '/dashboard/stores', '/a/:b', '/a%2Fb', '/a/*', '/a/products/7-name', '/a/products/7/orders/abc/success']) {
      expect(isPublicBuyerEntry(path, '', boot(store), false), path).toBe(false);
    }
    expect(isPublicBuyerEntry('/MyStore/products/7', '', boot(store), false)).toBe(false);
    expect(isPublicBuyerEntry('/MyStore', '', boot(undefined), false)).toBe(false);
  });
  test('keeps protected, preview, signed-in, non-root and payment return routes unchanged', () => {
    expect(isPublicBuyerEntry('/MyStore', '?preview=1', boot(store), false)).toBe(false);
    expect(isPublicBuyerEntry('/MyStore', '', boot(store), true)).toBe(false);
    expect(isPublicBuyerEntry('/MyStore', '', boot(store, {id: 1}), false)).toBe(false);
    expect(isPublicBuyerEntry('/MyStore', '', boot(store, null, '/app/'), false)).toBe(false);
    expect(isPublicBuyerEntry('/MyStore', '', boot({linkeablePage: {...store.linkeablePage, lockedDetail: true}}), false)).toBe(false);
    expect(isPublicBuyerEntry('/MyStore', '', boot({linkeablePage: {data: {model_type: 'biolink', password: 'protected'}}}), false)).toBe(false);
    expect(isPublicBuyerEntry('/MyStore/products/7/orders/UUID/success', '?tx_ref=test', boot({digitalProductOrderSuccessPage: {data: {}}}), false)).toBe(false);
    expect(isPublicBuyerEntry('/MyStore', '', boot({linkeablePage: {data: {model_type: 'link'}}}), false)).toBe(false);
  });
});

const routeComponents = vi.hoisted(() => ({
  storefront: () => null,
  product: () => null,
  service: () => null,
}));
vi.mock('@app/short-links/public-storefront-entry-page', () => ({Component: routeComponents.storefront}));
vi.mock('@app/digital-products/public/public-product-entry-page', () => ({Component: routeComponents.product}));
vi.mock('@app/services/public/public-service-entry-page', () => ({Component: routeComponents.service}));

test('selects the exact authorized buyer renderer for each bootstrap', async () => {
  expect((await loadPublicBuyerRoute(boot(store).loaders)).Component).toBe(routeComponents.storefront);
  expect((await loadPublicBuyerRoute(boot(product).loaders)).Component).toBe(routeComponents.product);
  expect((await loadPublicBuyerRoute(boot(service).loaders)).Component).toBe(routeComponents.service);
});
