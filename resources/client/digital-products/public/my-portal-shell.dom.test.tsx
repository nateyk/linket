/** @vitest-environment jsdom */
import {cleanup, render, screen, within} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, expect, test, vi} from 'vitest';

vi.mock('@ui/bootstrap-data/bootstrap-data-store', async importOriginal => ({
  ...(await importOriginal<typeof import('@ui/bootstrap-data/bootstrap-data-store')>()),
  getBootstrapData: () => ({
    settings: {
      base_url: 'https://linket.test',
      asset_url: '',
      public_images_url: 'https://media.link.et',
    },
  }),
}));
import {MyPortalShell} from './my-portal-shell';

const state = vi.hoisted(() => ({
  dark: false,
  branding: {
    site_name: 'Linket',
    logo_dark: 'images/logo-dark.svg',
    logo_light: 'images/logo-light.svg',
  },
}));
vi.mock('@ui/themes/use-is-dark-mode', () => ({useIsDarkMode: () => state.dark}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({branding: state.branding}),
}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => <>{message}</>}));
// The shell mounts the portal bottom nav on compact widths.
vi.mock('@ui/utils/hooks/use-media-query', () => ({useMediaQuery: () => true}));
vi.mock('@common/auth/use-auth', () => ({
  auth: {user: null, isLoggedIn: false},
  useAuth: () => ({user: null, isLoggedIn: false}),
}));
vi.mock('@common/auth/requests/use-logout', () => ({
  useLogout: () => ({mutate: vi.fn()}),
}));

afterEach(() => {
  cleanup();
  state.dark = false;
  state.branding.logo_dark = 'images/logo-dark.svg';
  state.branding.logo_light = 'images/logo-light.svg';
});

test('portal header follows the active light or dark theme', () => {
  const {rerender} = render(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  const logo = () => screen.getByRole('link', {name: 'Linket'}).querySelector('img');
  expect(logo()?.getAttribute('src')).toBe('https://media.link.et/images/logo-dark.svg?v=linket-blue-600');

  state.dark = true;
  rerender(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  expect(logo()?.getAttribute('src')).toBe('https://media.link.et/images/logo-light.svg?v=linket-blue-600');
});

test('uses the available logo when the preferred theme logo is missing', () => {
  state.branding.logo_dark = '';
  const {rerender} = render(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  const logo = () => screen.getByRole('link', {name: 'Linket'}).querySelector('img');
  expect(logo()?.getAttribute('src')).toBe('https://media.link.et/images/logo-light.svg?v=linket-blue-600');

  state.dark = true;
  state.branding.logo_dark = 'images/logo-dark.svg';
  state.branding.logo_light = '';
  rerender(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  expect(logo()?.getAttribute('src')).toBe('https://media.link.et/images/logo-dark.svg?v=linket-blue-600');
});

test('shows the site name when no logo is configured', () => {
  state.branding.logo_dark = '';
  state.branding.logo_light = '';
  render(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  expect(screen.getByRole('link', {name: 'Linket'}).querySelector('img')).toBeNull();
});

test('logo links to My Portal, not the public storefront', () => {
  const {container} = render(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  const logoLink = screen.getByRole('link', {name: 'Linket'});
  expect(logoLink.getAttribute('href')).toBe('/myportal');
  expect(logoLink.closest('header')).not.toBeNull();
  // The header itself names nothing else — "My Portal" now appears in the
  // bottom nav below it, not in the header.
  expect(
    within(container.querySelector('header')!).queryByText('My Portal'),
  ).toBeNull();
});

test('header contains only the logo link, with no nav and no Support link', () => {
  const {container} = render(
    <MemoryRouter>
      <MyPortalShell>Content</MyPortalShell>
    </MemoryRouter>,
  );
  const header = container.querySelector('header');
  expect(header).not.toBeNull();
  expect(header?.querySelector('nav')).toBeNull();
  expect(header?.querySelectorAll('a')).toHaveLength(1);
  expect(
    screen.queryByRole('link', {name: 'Support'})?.closest('header'),
  ).toBeNull();
});

test('footer contains a visible Support link to the tickets page', () => {
  const {container} = render(
    <MemoryRouter>
      <MyPortalShell>Content</MyPortalShell>
    </MemoryRouter>,
  );
  expect(container.querySelector('footer')).not.toBeNull();
  const support = screen.getByRole('link', {name: 'Support'});
  expect(support.getAttribute('href')).toBe('/myportal/tickets');
  expect(support.className).not.toContain('hidden');
  expect(support.closest('footer')).not.toBeNull();
});

test('shell pages render the portal bottom nav on compact widths', async () => {
  const {container} = render(
    <MemoryRouter initialEntries={['/myportal/courses/8/lessons/37']}>
      <MyPortalShell>Content</MyPortalShell>
    </MemoryRouter>,
  );
  const nav = await screen.findByRole('navigation', {
    name: 'Portal navigation',
  });
  // Six tabs: the five library destinations plus Account.
  expect(nav.querySelectorAll('button')).toHaveLength(6);
  expect(screen.getByRole('button', {name: 'My Portal'})).toBeTruthy();
  // The tab's accessible name is the full label; its visible text is the
  // compact "Audio".
  expect(screen.getByRole('button', {name: 'Audio library'})).toBeTruthy();
  expect(screen.getByText('Audio')).toBeTruthy();
  expect(screen.queryByRole('button', {name: 'Tickets'})).toBeNull();
  // A lesson page belongs to My courses, and the logo still goes home.
  expect(
    screen.getByRole('button', {name: 'My courses'}).getAttribute('aria-current'),
  ).toBe('page');
  expect(screen.getByRole('link', {name: 'Linket'}).getAttribute('href')).toBe(
    '/myportal',
  );
  expect(container.querySelector('header nav')).toBeNull();
});
