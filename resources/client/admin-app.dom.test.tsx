/** @vitest-environment jsdom */
import {beforeEach, expect, test, vi} from 'vitest';
import {render, waitFor} from '@testing-library/react';
import {setBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {AdminApp, createAdminRouter} from './admin-app';

const state = vi.hoisted(() => ({
  discovery: vi.fn(),
  authorization: vi.fn(() => null),
  provider: vi.fn((_: {router: ReturnType<typeof createAdminRouter>}) => null),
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
  CommonProvider: state.provider,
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


test('AdminApp reuses the initialized router across renders', async () => {
  state.provider.mockClear();
  const {rerender, unmount} = render(<AdminApp />);
  const router = state.provider.mock.calls[0]![0].router;
  try {
    await waitFor(() => expect(router.state.initialized).toBe(true));
    expect(Object.values(router.state.loaderData)).toContain('real admin insights loader');
    rerender(<AdminApp />);
    expect(state.provider.mock.calls.at(-1)![0].router).toBe(router);
    expect(state.authorization).toHaveBeenCalledTimes(1);
  } finally {
    unmount();
    router.dispose();
  }
});
