/**
 * @vitest-environment jsdom
 *
 * Hardening: the `/` route's loader read
 * `getBootstrapData().settings.homepage.type` unguarded. On an env whose
 * `settings` table lacks a `homepage` row (fresh/unseeded install),
 * `settings.homepage` is undefined → TypeError → the whole SPA entry crashes
 * to the error boundary for logged-out visitors. This pins graceful
 * degradation (missing `homepage` behaves like "not a loginPage") and keeps
 * the real `loginPage` → `/login` redirect intact.
 *
 * Approach notes:
 * - `appRouter` (a createBrowserRouter instance) only exposes loaders through
 *   its route objects, so the `/` child route's `loader` is located via
 *   `appRouter.routes` and invoked directly (same precedent as
 *   dashboard-routes.test.tsx invoking route loaders).
 * - Importing `@app/app-router` runs `createBrowserRouter` at module load,
 *   which reads `getBootstrapData().settings.html_base_uri` — so bootstrap
 *   data is seeded via `setBootstrapData` BEFORE a top-level-await dynamic
 *   `import('@app/app-router')` (keeps the module-graph cost out of the
 *   per-test timeout).
 * - `queryClient.ensureQueryData` (the loader's tail) is mocked to resolve
 *   null so no real fetch happens.
 * - `getSettingsPreviewMode()` only inspects `location.ancestorOrigins` /
 *   `window.frameElement`; under jsdom `ancestorOrigins` is undefined →
 *   `isInsideSettingsPreview: false` with no bootstrap data needs.
 */
import {
  setBootstrapData,
  type BootstrapDataState,
} from '@ui/bootstrap-data/bootstrap-data-store';
import {describe, expect, test, vi} from 'vitest';
import {render} from '@testing-library/react';
import {MemoryRouter} from 'react-router';

vi.mock('@common/core/common-provider', async importOriginal => ({
  ...await importOriginal<typeof import('@common/core/common-provider')>(),
  RootRoute: () => null,
}));

vi.mock('@common/http/query-client', async () => {
  const actual =
    await vi.importActual<typeof import('@common/http/query-client')>(
      '@common/http/query-client',
    );
  // Keep the real queryClient (methods may be touched at import time by the
  // router's module graph), but make ensureQueryData resolve null so the
  // loader's tail does no real work.
  return {
    ...actual,
    queryClient: new Proxy(actual.queryClient, {
      get(target, prop, receiver) {
        if (prop === 'ensureQueryData') return () => Promise.resolve(null);
        const value = Reflect.get(target, prop, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    }),
  };
});

function setFixture(data: Record<string, unknown>) {
  (setBootstrapData as unknown as BootstrapDataState['setData'])(data as never);
}

// Seed settings.html_base_uri before the module loads: createBrowserRouter
// runs at module-eval time and reads getBootstrapData().settings.html_base_uri.
// The import itself is hoisted to top-level await so its (large) module-graph
// cost doesn't eat into the per-test timeout.
setFixture({settings: {html_base_uri: ''}});
const {createAppRouter} = await import('@app/app-router');
const appRouter = createAppRouter();

function homeRouteLoader() {
  const rootRoute = appRouter.routes.find(r => r.id === 'root') as any;
  const homeRoute = rootRoute.children.find((r: any) => r.path === '/');
  expect(homeRoute, '"/" route must exist in appRouter').toBeTruthy();
  return homeRoute.loader as () => Promise<unknown>;
}

describe('root loader tolerates missing settings.homepage', () => {
  test('logged out, settings without homepage key: does not throw', async () => {
    // Fresh/unseeded env: NO `homepage` key under settings at all.
    setFixture({user: null, loaders: undefined, settings: {}});
    const loader = homeRouteLoader();

    const result = await loader();

    // Pre-fix this threw: TypeError: Cannot read properties of undefined
    // (reading 'type'). Post-fix the guard degrades to "not a loginPage"
    // and the loader continues to its (mocked) data tail.
    expect(result).toBeNull();
  });

  test('loginPage homepage + logged out: still redirects to /login', async () => {
    setFixture({
      user: null,
      loaders: undefined,
      settings: {homepage: {type: 'loginPage'}},
    });
    const loader = homeRouteLoader();

    const response = (await loader()) as Response;

    expect(response).toBeTruthy();
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('/login');
  });
});

describe('account purchase route loaders', () => {
  function loader(path: string) {
    const root = appRouter.routes.find(r => r.id === 'root') as any;
    const route = root.children.find((r: any) => r.path === path);
    expect(route).toBeTruthy();
    return route.loader as (args: {request: Request; params: Record<string, string>}) => Response | null;
  }
  const request = (path: string) => ({request: new Request('https://link.et' + path), params: {}});
  test('guest purchase route keeps a validated return destination', () => {
    setFixture({user: null, settings: {}});
    const response = loader('/account/purchases')(request('/account/purchases?section=orders'))!;
    expect(response.status).toBe(302);
    const location = new URL(response.headers.get('Location')!, 'https://link.et');
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('return_to')).toBe('/account/purchases?section=orders');
  });
  test('verified account enters Purchases and old non-purchase sections keep their destination', () => {
    setFixture({user: {id: 99, email_verified_at: '2026-12-01'}, settings: {}});
    const load = loader('/account/purchases');
    expect(load(request('/account/purchases'))).toBeNull();
    expect(load(request('/account/purchases?section=following'))?.headers.get('location')).toBe('/myportal?section=following');
    expect(load(request('/account/purchases?section=settings'))?.headers.get('location')).toBe('/account-settings/general');
  });
  test('legacy detail, recovery and orders select the correct route', () => {
    const legacy = loader('myportal');
    expect(legacy(request('/myportal?section=courses'))?.headers.get('location')).toBe('/account/purchases?section=courses');
    expect(legacy(request('/myportal?recovery=1'))).toBeNull();
    expect(loader('myportal/orders')(request('/myportal/orders'))?.headers.get('location')).toBe('/account/purchases?section=orders');
    expect(loader('myportal/orders')(request('/myportal/orders?recovery=1'))?.headers.get('location')).toBe('/myportal?recovery=1&section=orders');
  });
});


test('private preview route never sends a creator pageview; normal navigation still does', () => {
  setFixture({user: {id: 99}, settings: {}});
  const pageView = vi.fn();
  window.linketCreatorAnalytics = {pageView, consent: () => true, track: () => true};
  const root = appRouter.routes.find(r => r.id === 'root');
  const config = document.createElement('div');
  config.id = 'creator-analytics-config';
  document.body.append(config);
  try {
    const privatePreview = render(<MemoryRouter initialEntries={['/dashboard/items/5/course/preview']}>{root?.element}</MemoryRouter>);
    expect(config.dataset.authenticated).toBe('true');
    expect(pageView).not.toHaveBeenCalled();
    privatePreview.unmount();
    render(<MemoryRouter initialEntries={['/dashboard/items/5/course']}>{root?.element}</MemoryRouter>);
    expect(pageView).toHaveBeenCalledWith('/dashboard/items/5/course');
  } finally {
    delete window.linketCreatorAnalytics;
    config.remove();
  }
});
