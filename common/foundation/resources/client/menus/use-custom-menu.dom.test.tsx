/** @vitest-environment jsdom */
import {renderHook} from '@testing-library/react';
import {expect, test, vi} from 'vitest';
import {useCustomMenu} from './use-custom-menu';

const items = [
  {id: 'portal', action: '/myportal', label: 'My Portal'},
  {id: 'old', action: '/my-portal/', label: 'Old portal'},
  {id: 'typo', action: '/my-protal', label: 'Old portal'},
  {id: 'absolute', action: 'https://link.et/myportal/', label: 'My Portal'},
  {
    id: 'external',
    action: 'https://example.test/myportal',
    label: 'External portal',
  },
  {id: 'recovery', action: '/myportal?recovery=1', label: 'Purchase recovery'},
  {id: 'course', action: '/myportal/courses/1', label: 'Course'},
  {id: 'purchase', action: '/account/purchases', label: 'Purchases'},
  {id: 'contact', action: '/contact', label: 'Contact'},
];

const positions = [
  'homepage-navbar',
  'landing-page-navbar',
  'custom-page-navbar',
  'footer',
  'footer-secondary',
];

vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({
    base_url: 'https://link.et',
    menus: [
      {id: 'public-menu', positions, items},
      {id: 'account-menu', positions: ['auth-dropdown'], items},
    ],
  }),
}));

vi.mock('@common/auth/use-auth', () => ({
  useAuth: () => ({
    user: null,
    hasRole: () => false,
    hasPermission: () => false,
  }),
}));

test.each(positions)(
  'public %s excludes only legacy portal root destinations',
  position => {
    const {result} = renderHook(() => useCustomMenu(position));
    expect(result.current?.items.map(item => item.id)).toEqual([
      'external',
      'recovery',
      'course',
      'purchase',
      'contact',
    ]);
  },
);

test('account custom menu retains its original destinations', () => {
  const {result} = renderHook(() => useCustomMenu('auth-dropdown'));
  expect(result.current?.items.map(item => item.id)).toEqual(
    items.map(item => item.id),
  );
});
