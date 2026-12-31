/** @vitest-environment jsdom */
import {expect, test, vi} from 'vitest';
import {setBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {waitFor} from '@testing-library/react';
import {createPublicBuyerRouter} from './public-buyer-app';

const discovery = vi.hoisted(() => vi.fn());
vi.mock('@app/app-router', () => {
  discovery();
  return {appRoutes: [{id: 'root', children: [
    {path: '/login', loader: () => { throw Error('Duplicate auth route'); }},
    {path: 'dashboard', loader: () => 'dashboard'},
    {path: '/', loader: () => { throw Error('Stale store bootstrap'); }},
    {path: '*', loader: () => { throw Error('Stale store bootstrap'); }},
  ]}]};
});
vi.mock('@app/auth/app-login-page', () => ({Component: () => null}));
vi.mock('@app/short-links/public-storefront-entry-page', () => ({Component: () => null}));
vi.mock('@app/short-links/renderers/biolink-renderer/storefront-loading', () => ({StorefrontHydrationFallback: () => null}));
vi.mock('@common/core/common-provider', () => ({CommonProvider: () => null, RootRoute: () => null, RootErrorElement: () => null, rootRouteMiddleware: []}));

test('initial public store and guest login avoid full graph until authenticated navigation', async () => {
  window.history.replaceState(null, '', '/MyStore');
  setBootstrapData({user: null, loaders: {linkeablePage: {data: {model_type: 'biolink'}}}, settings: {html_base_uri: '/'}} as never);
  const router = createPublicBuyerRouter();
  try {
    await waitFor(() => expect(router.state.initialized).toBe(true));
    expect(router.state.errors).toBeNull();
    expect(router.state.location.pathname).toBe('/MyStore');
    expect(discovery).not.toHaveBeenCalled();
    await router.navigate('/login');
    expect(router.state.location.pathname).toBe('/login');
    expect(discovery).not.toHaveBeenCalled();
    await router.navigate('/dashboard');
    expect(router.state.location.pathname).toBe('/dashboard');
    expect(router.state.errors).toBeNull();
    expect(Object.values(router.state.loaderData)).toContain('dashboard');
    expect(discovery).toHaveBeenCalledTimes(1);
    expect(router.routes[0].children!.filter(route => route.path === '/login')).toHaveLength(1);
    const root = router.routes[0].children!.find(route => route.path === '/');
    const fallback = router.routes[0].children!.find(route => route.path === '*');
    for (const [route, pathname] of [[root, '/'], [fallback, '/OtherStore?section=services']] as const) {
      const url = `http://localhost:3000${pathname}`;
      const result = await (route!.loader as (args: {request: Request}) => Response)({request: new Request(url)});
      expect(result.headers.get('Location')).toBe(url);
      expect(result.headers.get('X-Remix-Reload-Document')).toBe('true');
    }
  } finally {
    router.dispose();
  }
});
