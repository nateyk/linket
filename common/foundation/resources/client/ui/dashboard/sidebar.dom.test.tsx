/**
 * @vitest-environment jsdom
 */
import {render, screen} from '@testing-library/react';
import {expect, test} from 'vitest';
import {MemoryRouter, NavLink} from 'react-router';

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
                <Sidebar.MenuButton render={<NavLink to="/dashboard/messages" />}>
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
  expect(messages.className).toContain('aria-[current=page]:hover:bg-sidebar-accent');
});
