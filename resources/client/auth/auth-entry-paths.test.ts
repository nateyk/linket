import {describe, expect, test} from 'vitest';
import {isGuestAuthEntryPath} from './auth-entry-paths';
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
