import {isCreatorDashboardEntry} from './dashboard-entry-paths';
import type {BootstrapData} from '@ui/bootstrap-data/bootstrap-data';
import {describe, expect, test} from 'vitest';

function fixture(user: boolean, basename = '/') {
  return {
    user: user ? {id: 42} : null,
    settings: {html_base_uri: basename},
  } as Pick<BootstrapData, 'user' | 'settings'>;
}

describe('creator dashboard cold entry eligibility', () => {
  test.each(['/dashboard', '/dashboard/', '/dashboard/items/new/digital', '/dashboard/items/6/course/preview', '/dashboard/services/new'])('selects canonical creator path %s', path => {
    expect(isCreatorDashboardEntry(path, fixture(true), false)).toBe(true);
  });

  test.each(['/dashboardish', '/admin', '/login', '/', '/account/purchases'])('keeps non-creator path %s on existing entry', path => {
    expect(isCreatorDashboardEntry(path, fixture(true), false)).toBe(false);
  });

  test('retains existing entry for guests, settings preview and custom basename', () => {
    expect(isCreatorDashboardEntry('/dashboard', fixture(false), false)).toBe(false);
    expect(isCreatorDashboardEntry('/dashboard', fixture(true), true)).toBe(false);
    expect(isCreatorDashboardEntry('/dashboard', fixture(true, '/sub/'), false)).toBe(false);
  });
});
