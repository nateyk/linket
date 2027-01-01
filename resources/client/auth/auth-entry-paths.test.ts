import {describe, expect, test, vi} from 'vitest';
import {isGuestAuthEntryPath, preloadGuestAuthPage, loadGuestLoginPage, loadGuestRegisterPage} from './auth-entry-paths';
import {guestAuthEntryRoutes} from './app-auth-entry-routes';

describe('guest auth startup route boundary', () => {
  test.each(['/login', '/login/', '/register', '/forgot-password', '/workspace/join/login', '/workspace/join/register'])(
    'recognizes only the lightweight guest route %s',
    path => expect(isGuestAuthEntryPath(path)).toBe(true),
  );

  test.each(['/dashboard', '/admin', '/account/purchases', '/login/other', '/verify-email', '/suspended', '/password/reset/token', '/oauth/authorize', '/'])(
    'keeps %s on the full route graph',
    path => expect(isGuestAuthEntryPath(path)).toBe(false),
  );

  test('initial router contains only guest authentication routes', () => {
    expect(guestAuthEntryRoutes().map(route => route.path).sort()).toEqual(
      ['/forgot-password', '/login', '/register', '/workspace/join/login', '/workspace/join/register'],
    );
  });
});

const components = vi.hoisted(() => ({login: () => null, register: () => null}));
vi.mock('@app/auth/app-login-page', () => ({Component: components.login}));
vi.mock('@app/auth/app-register-page', () => ({Component: components.register}));

test('auth route renderer loaders are the same ones used by the canonical router', async () => {
  const routes = guestAuthEntryRoutes();
  for (const path of ['/login', '/workspace/join/login']) {
    expect(routes.find(route => route.path === path)?.lazy).toBe(loadGuestLoginPage);
    await expect(preloadGuestAuthPage(path)).resolves.toBeUndefined();
  }
  for (const path of ['/register', '/workspace/join/register']) {
    expect(routes.find(route => route.path === path)?.lazy).toBe(loadGuestRegisterPage);
    await expect(preloadGuestAuthPage(path)).resolves.toBeUndefined();
  }
  await expect(preloadGuestAuthPage('/register/')).resolves.toBeUndefined();
  await expect(preloadGuestAuthPage('/forgot-password')).resolves.toBeUndefined();
  expect((await loadGuestLoginPage()).Component).toBe(components.login);
  expect((await loadGuestRegisterPage()).Component).toBe(components.register);
});
