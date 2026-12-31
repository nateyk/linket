import {beforeEach, describe, expect, test, vi} from 'vitest';
import type {RouteObject} from 'react-router';
import {createApplicationRouteDiscovery} from './application-route-discovery';

const state = vi.hoisted(() => ({
  user: {id: 42} as {id: number} | null,
  dashboardMiddleware: vi.fn(),
  canonicalLoads: vi.fn(),
  adminLoader: vi.fn(),
  adminLoads: vi.fn(),
}));
vi.mock('@common/admin/settings/preview/use-settings-preview-mode', () => ({
  getSettingsPreviewMode: () => ({isInsideSettingsPreview: false}),
}));
vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({
  getBootstrapData: () => ({
    user: state.user,
    settings: {html_base_uri: '/'},
  }),
}));
vi.mock('@app/dashboard/creator-dashboard-entry-routes', () => ({
  creatorDashboardEntryRoutes: [
    {
      path: 'dashboard',
      middleware: [state.dashboardMiddleware],
      children: [{index: true}, {path: 'items/new/:type'}],
    },
  ],
}));
vi.mock('@app/admin/admin-routes', () => {
  state.adminLoads();
  return {
    adminRoutes: [{path: 'admin', loader: state.adminLoader, children: [
      {path: 'insights', children: [{index: true}, {path: 'visitors'}, {path: 'events'}]},
    ]}],
  };
});
vi.mock('@app/app-router', async () => {
  state.canonicalLoads();
  const {creatorDashboardEntryRoutes} = await import('@app/dashboard/creator-dashboard-entry-routes');
  const {adminRoutes} = await import('@app/admin/admin-routes');
  return {
    appRoutes: [
      {id: 'root', children: [{path: 'login'}, ...creatorDashboardEntryRoutes, ...adminRoutes, {path: 'account/purchases'}, {path: '*'}]},
    ],
  };
});

type Discovery = ReturnType<typeof createApplicationRouteDiscovery>;

function invoke(discover: Discovery, path: string, patch: ReturnType<typeof vi.fn>, signal = new AbortController().signal) {
  return discover({path, patch, signal, matches: []} as unknown as Parameters<Discovery>[0]);
}

describe('application route discovery', () => {
  beforeEach(() => {
    state.user = {id: 42};
  });

  test('discovers the canonical admin insights tree without loading the full application graph', async () => {
    const discover = createApplicationRouteDiscovery([{path: 'dashboard'}]);
    const patch = vi.fn();
    await invoke(discover, '/admin/insights', patch);
    expect(patch).toHaveBeenCalledTimes(1);
    const [root, routes] = patch.mock.calls[0]!;
    expect(root).toBe('root');
    expect((routes as RouteObject[])[0]?.loader).toBe(state.adminLoader);
    expect(state.adminLoads).toHaveBeenCalledTimes(1);
    expect(state.canonicalLoads).not.toHaveBeenCalled();

    await invoke(discover, '/admin/insights/visitors', patch);
    expect(patch).toHaveBeenCalledTimes(1);
    expect(state.canonicalLoads).not.toHaveBeenCalled();
  });

  test('keeps dashboard middleware, expands once, and patches remaining canonical routes only when needed', async () => {
    const discover = createApplicationRouteDiscovery([{path: 'login'}]);
    const patch = vi.fn();
    await invoke(discover, '/dashboard/items/new/digital', patch);
    expect(patch).toHaveBeenCalledTimes(1);
    const [root, routes] = patch.mock.calls[0]!;
    expect(root).toBe('root');
    expect((routes as RouteObject[])[0]?.middleware).toEqual([state.dashboardMiddleware]);
    expect(state.canonicalLoads).not.toHaveBeenCalled();
    await invoke(discover, '/dashboard/items/new/ebook', patch);
    expect(patch).toHaveBeenCalledTimes(1);
    await invoke(discover, '/account/purchases', patch);
    expect(patch).toHaveBeenCalledTimes(2);
    expect((patch.mock.calls[1]![1] as RouteObject[]).map(route => route.path)).toEqual(['admin', 'account/purchases', '*']);
    await invoke(discover, '/admin', patch);
    expect(patch).toHaveBeenCalledTimes(2);
  });

  test('admin routes coexist with later canonical expansion without duplicating admin authorization', async () => {
    const discover = createApplicationRouteDiscovery([{path: 'dashboard'}]);
    const patch = vi.fn();
    await invoke(discover, '/admin/insights', patch);
    await invoke(discover, '/account/purchases', patch);
    expect(patch).toHaveBeenCalledTimes(2);
    expect((patch.mock.calls[1]![1] as RouteObject[]).map(route => route.path)).toEqual(['login', 'account/purchases', '*']);
  });

  test('unknown admin paths retain canonical not-found handling', async () => {
    const discover = createApplicationRouteDiscovery([{path: 'dashboard'}]);
    const patch = vi.fn();
    await invoke(discover, '/admin/unknown/path', patch);
    expect((patch.mock.calls[0]![1] as RouteObject[]).map(route => route.path)).toEqual(['login', 'admin', 'account/purchases', '*']);
  });

  test('unknown authenticated dashboard path discovers the canonical catch-all', async () => {
    const discover = createApplicationRouteDiscovery([{path: 'login'}]);
    const patch = vi.fn();
    await invoke(discover, '/dashboard/unknown/path', patch);
    expect((patch.mock.calls[0]![1] as RouteObject[]).map(route => route.path)).toEqual(['dashboard', 'admin', 'account/purchases', '*']);
  });

  test('does not patch dashboard-specific entry on guest navigation', async () => {
    state.user = null;
    const discover = createApplicationRouteDiscovery([{path: 'login'}]);
    const patch = vi.fn();
    await invoke(discover, '/dashboard', patch);
    expect((patch.mock.calls[0]![1] as RouteObject[]).map(route => route.path)).toEqual(['dashboard', 'admin', 'account/purchases', '*']);
  });

  test('ignores cancelled discovery so later navigation can still resolve', async () => {
    const discover = createApplicationRouteDiscovery([{path: 'login'}]);
    const patch = vi.fn();
    const controller = new AbortController();
    controller.abort();
    await invoke(discover, '/dashboard', patch, controller.signal);
    expect(patch).not.toHaveBeenCalled();
    await invoke(discover, '/dashboard', patch);
    expect(patch).toHaveBeenCalledTimes(1);
  });
});
