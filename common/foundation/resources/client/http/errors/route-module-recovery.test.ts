/** @vitest-environment jsdom */
import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  claimAutomaticRouteReload,
  isRouteModuleLoadError,
  shouldAutomaticallyReloadRoute,
} from './route-module-recovery';

describe('route module recovery', () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('recognizes browser module fetch failures without swallowing other errors', () => {
    for (const message of [
      'Failed to fetch dynamically imported module: https://link.et/build/assets/admin-layout-test.js',
      'Importing a module script failed.',
      'error loading dynamically imported module: /build/assets/app.js',
      'Unable to preload CSS for /build/assets/app.css',
    ]) {
      expect(isRouteModuleLoadError(new TypeError(message))).toBe(true);
    }
    for (const error of [
      new TypeError('Failed to fetch'),
      new Error('Request failed with status code 403'),
      new SyntaxError('Unexpected token'),
      new Error('temporary outage'),
      {status: 404},
      'Failed to fetch dynamically imported module',
    ]) {
      expect(isRouteModuleLoadError(error)).toBe(false);
    }
  });

  it('automatically recovers from known read-only transitions, never an existing form', () => {
    expect(shouldAutomaticallyReloadRoute('/notifications', '/admin/items/8')).toBe(true);
    expect(shouldAutomaticallyReloadRoute('/admin/users', '/admin/users/16/details')).toBe(true);
    expect(shouldAutomaticallyReloadRoute('/login', '/dashboard')).toBe(true);
    expect(shouldAutomaticallyReloadRoute('/dashboard', '/admin/insights')).toBe(true);
    expect(shouldAutomaticallyReloadRoute('/admin/insights', '/admin/insights/visitors')).toBe(true);
    expect(shouldAutomaticallyReloadRoute('/admin/insights/events', '/admin/insights')).toBe(true);
    expect(shouldAutomaticallyReloadRoute('/dashboard/items/8/edit', '/admin/insights')).toBe(false);
    expect(shouldAutomaticallyReloadRoute('/admin/settings/general', '/admin/insights')).toBe(false);
    expect(shouldAutomaticallyReloadRoute('/login', '/admin/insights')).toBe(false);
    expect(shouldAutomaticallyReloadRoute('/login', '/register')).toBe(false);
    expect(shouldAutomaticallyReloadRoute('/dashboard/items/8/edit', '/admin/items/8')).toBe(false);
    expect(shouldAutomaticallyReloadRoute('/admin/users/16/details', '/admin/users/16/details')).toBe(false);
    expect(shouldAutomaticallyReloadRoute('/dashboard', '/dashboard/items/new/digital')).toBe(false);
    expect(shouldAutomaticallyReloadRoute(undefined, '/admin/items/8')).toBe(false);
  });

  it('claims once per tab and expires the bounded recovery cooldown', () => {
    expect(claimAutomaticRouteReload(1000)).toBe(true);
    expect(claimAutomaticRouteReload(1000)).toBe(false);
    expect(claimAutomaticRouteReload(60_999)).toBe(false);
    expect(claimAutomaticRouteReload(61_000)).toBe(true);
    expect(claimAutomaticRouteReload(59_000)).toBe(false);
  });

  it('fails closed if browser storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage blocked');
    });
    expect(claimAutomaticRouteReload(1000)).toBe(false);
  });
});
