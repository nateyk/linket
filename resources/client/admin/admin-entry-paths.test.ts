import type {BootstrapData} from '@ui/bootstrap-data/bootstrap-data';
import {describe, expect, test} from 'vitest';
import {isAdminEntry} from './admin-entry-paths';

function fixture(user: boolean, basename = '/') {
  return {
    user: user ? {id: 42} : null,
    settings: {html_base_uri: basename},
  } as Pick<BootstrapData, 'user' | 'settings'>;
}

describe('admin entry eligibility', () => {
  test.each(['/admin', '/admin/', '/admin/insights', '/admin/insights/visitors', '/admin/items/7', '/admin/settings/general'])('uses the canonical admin entry for %s', path => {
    expect(isAdminEntry(path, fixture(true), false)).toBe(true);
  });

  test.each(['/adminish', '/dashboard', '/login', '/', '/admin/biolinks', '/admin/biolinks/4'])('keeps the existing entry for %s', path => {
    expect(isAdminEntry(path, fixture(true), false)).toBe(false);
  });

  test('keeps guests, embedded previews and custom base paths on the full entry', () => {
    expect(isAdminEntry('/admin/insights', fixture(false), false)).toBe(false);
    expect(isAdminEntry('/admin/insights', fixture(true), true)).toBe(false);
    expect(isAdminEntry('/admin/insights', fixture(true, '/sub/'), false)).toBe(false);
  });
});
