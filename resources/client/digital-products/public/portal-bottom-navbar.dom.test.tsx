/**
 * @vitest-environment jsdom
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import {afterEach, expect, test, vi} from 'vitest';
import {createMemoryRouter, RouterProvider} from 'react-router';
import {PortalBottomNavbar} from './portal-bottom-navbar';
import type {PortalSection} from './portal-section';

// jsdom does not implement Element.getAnimations, which Base UI's
// ScrollArea (inside the Dropdown content) calls on a timeout. Scoped to
// this file only: a global stub breaks Base UI dialog closing elsewhere —
// dialogs wait on animations that never finish in jsdom and stay mounted
// with data-ending-style.
if (typeof Element.prototype.getAnimations !== 'function') {
  Element.prototype.getAnimations = () => [];
}

const state = vi.hoisted(() => ({
  compact: true,
  user: null as {id: number; unread_notifications_count?: number} | null,
  ownsStore: false,
  navigateFn: vi.fn(),
  logoutFn: vi.fn(),
}));

vi.mock('@ui/utils/hooks/use-media-query', () => ({
  useMediaQuery: () => state.compact,
}));

vi.mock('@common/auth/use-auth', () => ({
  useAuth: () => ({
    user: state.user,
    isLoggedIn: !!state.user,
    hasPermission: () => true,
    hasRole: () => true,
  }),
}));

vi.mock('./use-owns-portal-store', () => ({
  useOwnsPortalStore: () => state.ownsStore,
}));

vi.mock('@common/auth/requests/use-logout', () => ({
  useLogout: () => ({mutate: state.logoutFn}),
}));

vi.mock('@common/ui/navigation/use-navigate', () => ({
  useNavigate: () => state.navigateFn,
}));

afterEach(() => {
  cleanup();
  state.compact = true;
  state.user = null;
  state.ownsStore = false;
  state.navigateFn.mockClear();
  state.logoutFn.mockClear();
});

function renderNav({
  initialPath = '/myportal?section=courses',
  mode = 'guest' as const,
  activeSection = 'courses' as PortalSection,
  onSectionChange = vi.fn(),
}: {
  initialPath?: string;
  mode?: 'auth' | 'guest';
  activeSection?: PortalSection;
  onSectionChange?: (section: PortalSection) => void;
} = {}) {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <PortalBottomNavbar
            mode={mode}
            activeSection={activeSection}
            onSectionChange={onSectionChange}
          />
        ),
      },
    ],
    {initialEntries: [initialPath]},
  );
  return {onSectionChange, ...render(<RouterProvider router={router} />)};
}

test('bottom navbar is a labelled navigation landmark with seven tabs', async () => {
  renderNav();
  const nav = await screen.findByRole('navigation', {
    name: 'Portal navigation',
  });
  const tabs = within(nav).getAllByRole('button');
  expect(tabs).toHaveLength(7);
  expect(within(nav).getByText('Portal')).toBeTruthy();
  expect(within(nav).getByText('Courses')).toBeTruthy();
  expect(within(nav).getByText('Files')).toBeTruthy();
  // Compact label: the tab reads "Audio", the full "Audio library" only
  // in the sidebar.
  expect(within(nav).getByText('Audio')).toBeTruthy();
  expect(within(nav).queryByText('Audio library')).toBeNull();
  expect(within(nav).getByText('Orders')).toBeTruthy();
  expect(within(nav).getByText('Account')).toBeTruthy();
  // Tickets is a route, not a tab — it stays in the sidebar / footer.
  expect(within(nav).queryByText('Tickets')).toBeNull();
  expect(nav.className).toContain('border-t');
  expect(nav.className).toContain('bg-background');
  expect(nav.className).toContain('safe-area-inset-bottom');
  for (const tab of tabs) {
    expect(tab.className).toContain('min-w-0');
    expect(tab.className).toContain('flex-1');
    expect(tab.className).toContain('focus-visible:outline-2');
    expect(tab.querySelector('span')?.className).not.toContain('truncate');
    expect(tab.hasAttribute('aria-label')).toBe(false);
  }
});

test('active state follows the active section', async () => {
  renderNav({activeSection: 'courses'});
  const nav = await screen.findByRole('navigation', {
    name: 'Portal navigation',
  });
  const current = within(nav).getAllByRole('button', {current: 'page'});
  expect(current).toHaveLength(1);
  expect(current[0].textContent).toBe('Courses');
});

test('section tabs call onSectionChange instead of navigating', async () => {
  const {onSectionChange} = renderNav({activeSection: 'overview'});
  fireEvent.click(screen.getByRole('button', {name: 'Files'}));
  expect(onSectionChange).toHaveBeenCalledWith('downloads');
  expect(state.navigateFn).not.toHaveBeenCalled();
});

test('tickets pages mark no tab current', async () => {
  renderNav({initialPath: '/myportal/tickets', activeSection: 'overview'});
  const nav = await screen.findByRole('navigation', {
    name: 'Portal navigation',
  });
  expect(within(nav).queryAllByRole('button', {current: 'page'})).toHaveLength(
    0,
  );
});

test('Account opens the portal account menu for guests', async () => {
  renderNav({mode: 'guest', activeSection: 'overview'});
  fireEvent.click(screen.getByRole('button', {name: 'Account'}));
  expect(await screen.findByRole('menuitem', {name: 'Tickets'})).toBeTruthy();
  expect(
    screen.queryByRole('menuitem', {name: 'Back to seller dashboard'}),
  ).toBeNull();
  expect(screen.getByRole('menuitem', {name: 'Account settings'})).toBeTruthy();
  expect(screen.getByRole('menuitem', {name: 'Create account'})).toBeTruthy();
  expect(screen.getByRole('menuitem', {name: 'Login'})).toBeTruthy();
  expect(screen.getByRole('menuitem', {name: 'Switch email'})).toBeTruthy();
  expect(screen.queryByRole('menuitem', {name: 'Log out'})).toBeNull();
});

test('store owners can return to the seller dashboard', async () => {
  state.ownsStore = true;
  state.user = {id: 7};
  renderNav({mode: 'auth', activeSection: 'overview'});
  fireEvent.click(screen.getByRole('button', {name: 'Account'}));
  fireEvent.click(
    await screen.findByRole('menuitem', {name: 'Back to seller dashboard'}),
  );
  expect(state.navigateFn).toHaveBeenCalledWith('/dashboard');
});

test('Account menu shows Log out for signed-in buyers', async () => {
  state.user = {id: 7, unread_notifications_count: 0};
  renderNav({mode: 'auth', activeSection: 'overview'});
  fireEvent.click(screen.getByRole('button', {name: 'Account'}));
  const logout = await screen.findByRole('menuitem', {name: 'Log out'});
  expect(
    screen.queryByRole('menuitem', {name: 'Back to seller dashboard'}),
  ).toBeNull();
  expect(screen.queryByRole('menuitem', {name: 'Create account'})).toBeNull();
  fireEvent.click(logout);
  expect(state.logoutFn).toHaveBeenCalled();
});

test('bottom navbar is hidden on desktop widths', () => {
  state.compact = false;
  renderNav();
  expect(
    screen.queryByRole('navigation', {name: 'Portal navigation'}),
  ).toBeNull();
});
