/**
 * @vitest-environment jsdom
 */
import {render, screen} from '@testing-library/react';
import {expect, test} from 'vitest';
import {MemoryRouter, NavLink} from 'react-router';
import {SettingsIcon} from 'lucide-react';

import {DashboardLayout} from './dashboard-layout';
import {Sidebar} from './sidebar';

function renderSidebar(sidebarProps: {['aria-label']?: string} = {}) {
  return render(
    <DashboardLayout.Root name="test">
      <DashboardLayout.Content>
        <Sidebar.Root side="left" collapsible="icon" {...sidebarProps}>
          <a href="#one">One</a>
        </Sidebar.Root>
        <main>content</main>
      </DashboardLayout.Content>
    </DashboardLayout.Root>,
  );
}

test('sidebar root is a navigation landmark with a default label (A-10)', () => {
  renderSidebar();

  const nav = document.querySelector<HTMLElement>('[data-slot="sidebar"]');
  expect(nav).toBeTruthy();
  expect(nav!.tagName).toBe('NAV');
  expect(nav!.getAttribute('aria-label')).toBe('Main navigation');
});

test('consumers can override the sidebar landmark label (A-10)', () => {
  renderSidebar({'aria-label': 'Settings navigation'});

  const nav = document.querySelector<HTMLElement>('[data-slot="sidebar"]');
  expect(nav!.tagName).toBe('NAV');
  expect(nav!.getAttribute('aria-label')).toBe('Settings navigation');
});

test('layout shell tracks the dynamic viewport without clipping positioned children', () => {
  renderSidebar();

  // Mobile browser chrome changes the visual viewport height while the app is
  // open. The dashboard shell must follow that dynamic viewport so its footer
  // navigation cannot be stranded above or below the visible screen.
  const root = document.querySelector<HTMLElement>(
    '[class*="group/dashboard-layout"]',
  );
  expect(root).toBeTruthy();
  expect(root!.className).toContain('h-screen');
  expect(root!.className).toContain('supports-[height:100dvh]:h-dvh');
  expect(root!.className).toContain('overflow-clip');
  expect(root!.className).not.toContain('overflow-hidden');

  const nav = document.querySelector<HTMLElement>('[data-slot="sidebar"]');
  expect(nav!.className).toContain('min-h-0');
  expect(nav!.className).toContain('overflow-hidden');

  const content = document.querySelector<HTMLElement>(
    '[data-slot="dashboard-content"]',
  );
  expect(content).toBeTruthy();
  expect(content!.className).not.toContain('overflow-hidden');
});

test('menu buttons keep active state stronger than hover and expose focus visibly', () => {
  render(
    <DashboardLayout.Root name="test">
      <DashboardLayout.Content>
        <MemoryRouter initialEntries={['/dashboard/messages']}>
          <Sidebar.Root side="left">
            <Sidebar.Menu>
              <Sidebar.MenuItem>
                <Sidebar.MenuButton render={<NavLink to="/dashboard/pixels" />}>
                  Tracking pixels
                </Sidebar.MenuButton>
              </Sidebar.MenuItem>
              <Sidebar.MenuItem>
                <Sidebar.MenuButton
                  render={<NavLink to="/dashboard/messages" />}
                >
                  Messages
                </Sidebar.MenuButton>
              </Sidebar.MenuItem>
            </Sidebar.Menu>
          </Sidebar.Root>
        </MemoryRouter>
      </DashboardLayout.Content>
    </DashboardLayout.Root>,
  );

  const trackingPixels = screen.getByRole('link', {name: 'Tracking pixels'});
  const messages = screen.getByRole('link', {name: 'Messages'});

  expect(trackingPixels.className).toContain('hover:bg-sidebar-accent/60');
  expect(trackingPixels.className).toContain('focus-visible:outline-2');
  expect(messages.getAttribute('aria-current')).toBe('page');
  expect(messages.className).toContain(
    'aria-[current=page]:hover:bg-sidebar-accent',
  );
});

test('collapsed icon rail retains accessible names for its links', () => {
  render(
    <MemoryRouter>
      <DashboardLayout.Root
        name="icon-sidebar-test"
        defaultLeftSidebarStatus="collapsed"
      >
        <Sidebar.Root collapsible="icon">
          <Sidebar.Menu>
            <Sidebar.MenuItem>
              <Sidebar.MenuButton
                icon={<SettingsIcon />}
                render={<NavLink to="/settings" />}
              >
                Settings
              </Sidebar.MenuButton>
            </Sidebar.MenuItem>
          </Sidebar.Menu>
        </Sidebar.Root>
      </DashboardLayout.Root>
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', {name: 'Settings'})).toBeTruthy();
  expect(screen.getByRole('navigation').hasAttribute('inert')).toBe(false);
});

test('offcanvas sidebar is inert when collapsed', () => {
  render(
    <DashboardLayout.Root
      name="offcanvas-sidebar-test"
      defaultLeftSidebarStatus="collapsed"
    >
      <Sidebar.Root collapsible="offcanvas">
        <a href="/settings">Settings</a>
      </Sidebar.Root>
    </DashboardLayout.Root>,
  );
  expect(
    document.querySelector('[data-slot="sidebar"]')?.hasAttribute('inert'),
  ).toBe(true);
});

test('sidebar toggle exposes expanded state', () => {
  render(
    <DashboardLayout.Root name="toggle-sidebar-test">
      <DashboardLayout.SidebarToggle />
    </DashboardLayout.Root>,
  );
  expect(
    screen
      .getByRole('button', {name: 'Collapse sidebar'})
      .getAttribute('aria-expanded'),
  ).toBe('true');
});

test('bulk selection bar gives icon actions accessible names and can wrap', () => {
  render(
    <DashboardLayout.Root name="bulk-actions-test">
      <DashboardLayout.FloatingActions
        selectedItemsCount={2}
        onClear={() => {}}
        onSelectAll={() => {}}
      >
        <button>Delete selection</button>
      </DashboardLayout.FloatingActions>
    </DashboardLayout.Root>,
  );
  expect(screen.getByRole('button', {name: 'Clear selection'})).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Select all'})).toBeTruthy();
  const bar = screen.getByRole('button', {
    name: 'Clear selection',
  }).parentElement!;
  expect(bar.className).toContain('flex-wrap');
  expect(bar.className).toContain('sm:min-w-110');
});
