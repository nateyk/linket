/** @vitest-environment jsdom */
import {render, screen, cleanup} from '@testing-library/react';
import {afterEach, expect, test, vi} from 'vitest';
import {cloneElement, type ReactElement, type ReactNode} from 'react';
import {MemoryRouter} from 'react-router';
import {AccountPurchasesLayout} from './account-purchases-layout';

const childrenOnly = vi.hoisted(() => ({children}: {children?: ReactNode}) => children ?? null);
vi.mock('@common/ui/dashboard/dashboard-layout', () => ({
  DashboardLayout: {
    Root: childrenOnly, Navbar: childrenOnly, Content: childrenOnly,
  },
}));
vi.mock('@common/ui/dashboard/sidebar', () => ({
  Sidebar: {
    Root: childrenOnly, Header: childrenOnly, Content: childrenOnly, Group: childrenOnly,
    GroupLabel: childrenOnly, GroupContent: childrenOnly, Menu: childrenOnly, MenuItem: childrenOnly,
    MenuButton: ({render, children, 'aria-current': current}: {render: ReactElement<any>; children: ReactNode; 'aria-current'?: string}) =>
      cloneElement(render, {'aria-current': current}, children),
  },
}));
vi.mock('@common/ui/navigation/navbar/navbar', () => ({
  Navbar: {Logo: () => <span>Linket</span>, Content: childrenOnly, AuthContent: () => <button>Account menu</button>},
}));

afterEach(cleanup);

test.each([
  ['/account/purchases', 'Overview'],
  ['/account/purchases?section=orders', 'Orders'],
  ['/account/purchases/courses/4/lessons/2', 'Courses'],
  ['/account/purchases/downloads/order', 'Downloads'],
  ['/account/purchases/audio/order', 'Audio'],
])('account navigation marks only the active section at %s', (path, active) => {
  render(<MemoryRouter initialEntries={[path]}><AccountPurchasesLayout><main>Buyer content</main></AccountPurchasesLayout></MemoryRouter>);
  const nav = ['Overview', 'Orders', 'Courses', 'Downloads', 'Audio'];
  for (const label of nav) {
    const link = screen.getByRole('link', {name: label});
    expect(link.getAttribute('aria-current')).toBe(label === active ? 'page' : null);
  }
  expect(screen.getByRole('link', {name: 'Account settings'}).getAttribute('href')).toBe('/account-settings/general');
  expect(screen.getByRole('link', {name: 'Following'}).getAttribute('href')).toBe('/myportal?section=following');
  expect(screen.getByRole('link', {name: 'Messages'}).getAttribute('href')).toBe('/myportal/messages');
  expect(screen.getByRole('link', {name: 'Tickets'}).getAttribute('href')).toBe('/myportal/tickets');
  expect(screen.getByRole('button', {name: 'Account menu'})).toBeTruthy();
  expect(screen.getByText('Buyer content')).toBeTruthy();
});
