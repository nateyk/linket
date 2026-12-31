/** @vitest-environment jsdom */
import {beforeEach, expect, test, vi} from 'vitest';
import {waitFor} from '@testing-library/react';
import {setBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {createAdminRouter} from './admin-app';

const state = vi.hoisted(() => ({
  discovery: vi.fn(),
  authorization: vi.fn(() => null),
}));
vi.mock('@app/admin/admin-routes', () => ({
  adminRoutes: [{
    path: 'admin', loader: state.authorization,
    children: [
      {path: 'insights', loader: () => 'real admin insights loader'},
      {path: 'items', loader: () => 'real admin items loader'},
    ],
  }],
}));
vi.mock('@app/app-router', async () => {
  state.discovery();
  const {adminRoutes} = await import('@app/admin/admin-routes');
  return {appRoutes: [{id: 'root', children: [...adminRoutes, {
    path: 'account/purchases', loader: () => 'authorized purchase route',
  }]}]};
});
vi.mock('@app/application-root', () => ({CreatorConversionRoot: () => null}));
vi.mock('@common/core/common-provider', () => ({
  CommonProvider: () => null,
  RootErrorElement: () => null,
  rootRouteMiddleware: [],
}));

beforeEach(() => {
  window.history.replaceState(null, '', '/admin/insights');
  setBootstrapData({user: {id: 42}, settings: {html_base_uri: '/'}} as never);
  state.discovery.mockClear();
  state.authorization.mockClear();
});

test('cold admin router retains the canonical permission loader and discovers other routes only on demand', async () => {
  const router = createAdminRouter();
  try {
    await waitFor(() => expect(router.state.initialized).toBe(true));
    expect(state.authorization).toHaveBeenCalled();
    expect(Object.values(router.state.loaderData)).toContain('real admin insights loader');
    expect(state.discovery).not.toHaveBeenCalled();

    await router.navigate('/admin/items');
    expect(router.state.errors).toBeNull();
    expect(Object.values(router.state.loaderData)).toContain('real admin items loader');
    expect(state.discovery).not.toHaveBeenCalled();

    await router.navigate('/account/purchases');
    expect(router.state.errors).toBeNull();
    expect(Object.values(router.state.loaderData)).toContain('authorized purchase route');
    expect(state.discovery).toHaveBeenCalledTimes(1);
    expect(router.routes[0].children!.filter(route => route.path === 'admin')).toHaveLength(1);
  } finally {
    router.dispose();
  }
});
