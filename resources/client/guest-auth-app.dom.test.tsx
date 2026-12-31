/** @vitest-environment jsdom */
import {beforeEach, expect, test, vi} from 'vitest';
import {setBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {waitFor} from '@testing-library/react';
import {createGuestAuthRouter} from './guest-auth-app';

const discovery = vi.hoisted(() => vi.fn());
vi.mock('@app/app-router', () => {
  discovery();
  return {
    appRoutes: [{
      id: 'root',
      children: [
        {path: '/login', loader: () => { throw Error('Duplicate login route'); }},
        {path: '/register', loader: () => { throw Error('Duplicate registration route'); }},
        {path: 'dashboard', loader: () => 'authorized dashboard'},
        {path: '*', loader: () => 'public storefront'},
      ],
    }],
  };
});
vi.mock('@app/auth/app-login-page', () => ({Component: () => null}));
vi.mock('@app/auth/app-register-page', () => ({Component: () => null}));
vi.mock('@common/core/common-provider', () => ({
  CommonProvider: () => null,
  RootRoute: () => null,
  RootErrorElement: () => null,
  rootRouteMiddleware: [],
}));

beforeEach(() => {
  window.history.replaceState(null, '', '/login');
  setBootstrapData({user: null, settings: {html_base_uri: '/'}} as never);
  discovery.mockClear();
});

test('guest auth avoids discovering the rest of the app until navigation needs it', async () => {
  const router = createGuestAuthRouter();
  try {
    await waitFor(() => expect(router.state.initialized).toBe(true));
    expect(discovery).not.toHaveBeenCalled();
    const initial = router.routes[0].children!;
    expect(initial.some(route => route.path === 'dashboard')).toBe(false);

    await router.navigate('/register');
    expect(router.state.location.pathname).toBe('/register');
    expect(discovery).not.toHaveBeenCalled();

    await router.navigate('/dashboard');
    expect(router.state.location.pathname).toBe('/dashboard');
    expect(router.state.errors).toBeNull();
    expect(Object.values(router.state.loaderData)).toContain('authorized dashboard');
    expect(discovery).toHaveBeenCalledTimes(1);
    expect(router.routes[0].children!.filter(route => route.path === '/login')).toHaveLength(1);

    await router.navigate('/SomeCreator');
    expect(Object.values(router.state.loaderData)).toContain('public storefront');
    expect(router.state.errors).toBeNull();
  } finally {
    router.dispose();
  }
});
