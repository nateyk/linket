/**
 * @vitest-environment jsdom
 */
import {ColorSchemeContext} from '@common/core/color-scheme-provider';
import {cleanup, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {ReactElement} from 'react';
import {MemoryRouter} from 'react-router';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {Header} from './header';

function renderWithProviders(ui: ReactElement, initialEntries = ['/']) {
  return render(
    <ColorSchemeContext.Provider
      value={{colorScheme: 'light', setColorScheme: vi.fn()}}
    >
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </ColorSchemeContext.Provider>,
  );
}

const authState = vi.hoisted(() => ({
  isLoggedIn: false,
  user: null as null | {id: number; name: string; image?: string | null},
  redirectUri: '/dashboard',
}));

const settingsState = vi.hoisted(() => ({
  registrationDisable: false,
  userChangeTheme: true,
}));

vi.mock('@common/auth/use-auth', () => ({
  useAuth: () => ({
    isLoggedIn: authState.isLoggedIn,
    user: authState.user,
    getRedirectUri: () => authState.redirectUri,
  }),
}));

vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({
    branding: {
      site_name: 'Linket',
      logo_dark: 'images/logo-dark.svg',
      logo_light: 'images/logo-light.svg',
      logo_dark_mobile: 'images/mobile-logo-dark.svg',
      logo_light_mobile: 'images/mobile-logo-light.svg',
    },
    registration: {disable: settingsState.registrationDisable},
    themes: {user_change: settingsState.userChangeTheme},
  }),
}));

vi.mock('@ui/bootstrap-data/bootstrap-data-store', async importOriginal => {
  const actual =
    await importOriginal<
      typeof import('@ui/bootstrap-data/bootstrap-data-store')
    >();
  return {
    ...actual,
    getBootstrapData: () => ({
      settings: {base_url: 'https://linket.test', asset_url: ''},
    }),
  };
});

vi.mock('@common/ui/navigation/navbar/navbar-color-scheme-toggle', () => ({
  NavbarColorSchemeToggle: () => (
    <button type="button" aria-label="Switch to dark mode" />
  ),
}));

vi.mock('@common/ui/navigation/navbar/navbar-auth-user', () => ({
  NavbarAuthUser: () => <button type="button">Account menu</button>,
}));

beforeEach(() => {
  authState.isLoggedIn = false;
  authState.user = null;
  authState.redirectUri = '/dashboard';
  settingsState.registrationDisable = false;
  settingsState.userChangeTheme = true;
});

afterEach(cleanup);

describe('Linket landing Header', () => {
  test('groups dedicated feature pages and keeps resource links and guest CTAs', () => {
    renderWithProviders(<Header />, ['/']);

    expect(screen.getByRole('button', {name: 'Features'})).toBeTruthy();
    expect(screen.getByRole('button', {name: /Resources/i})).toBeTruthy();
    expect(
      screen.getByRole('link', {name: 'Pricing'}).getAttribute('href'),
    ).toBe('/pricing');
    expect(
      screen.getByRole('link', {name: 'Contact'}).getAttribute('href'),
    ).toBe('/contact');
    const sell = within(screen.getByRole('list', {name: 'Sell'}));
    const grow = within(screen.getByRole('list', {name: 'Grow'}));
    expect(
      sell.getByRole('link', {name: /Digital Downloads/i}).getAttribute('href'),
    ).toBe('/features/downloads');
    expect(
      sell.getByRole('link', {name: /Online Courses/i}).getAttribute('href'),
    ).toBe('/features/courses');
    expect(
      sell.getByRole('link', {name: /^Services/i}).getAttribute('href'),
    ).toBe('/features/services');
    expect(
      grow
        .getByRole('link', {name: /Storefront Builder/i})
        .getAttribute('href'),
    ).toBe('/features/storefront-builder');
    expect(
      grow
        .getByRole('link', {name: /Checkout & Payouts/i})
        .getAttribute('href'),
    ).toBe('/features/creator-payments');
    expect(
      grow
        .getByRole('link', {name: /Storefront Insights/i})
        .getAttribute('href'),
    ).toBe('/features/insights');
    expect(
      screen.getByRole('link', {name: /Help Center/i}).getAttribute('href'),
    ).toBe('/hc');
    expect(
      screen.getByRole('link', {name: 'Sign in'}).getAttribute('href'),
    ).toBe('/login');
    expect(
      screen.getByRole('link', {name: 'Get started'}).getAttribute('href'),
    ).toBe('/register');
    expect(screen.queryByRole('link', {name: 'Dashboard'})).toBeNull();
  });

  test.each(['/', '/pricing', '/contact', '/blog', '/hc', '/features/downloads'])(
    'keeps the same desktop navigation on %s',
    pathname => {
      renderWithProviders(<Header />, [pathname]);
      const nav = screen.getByRole('navigation', {name: 'Main navigation'});
      const links = within(nav).getAllByRole('link');
      expect(links.map(link => link.getAttribute('href'))).toEqual([
        '/features/downloads',
        '/features/courses',
        '/features/services',
        '/features/storefront-builder',
        '/features/creator-payments',
        '/features/insights',
        '/#from-your-first-idea-to-your-first-sale',
        '/#real-creators-real-storefronts',
        '/hc',
        '/blog',
        '/contact',
        '/pricing',
        '/contact',
      ]);
      expect(within(nav).queryByRole('list', {name: 'More'})).toBeNull();
    },
  );

  test('routes Pricing to /pricing and marks the active route off-landing', () => {
    renderWithProviders(<Header />, ['/pricing']);

    const pricingLink = screen.getByRole('link', {name: 'Pricing'});
    expect(pricingLink.getAttribute('href')).toBe('/pricing');
    expect(pricingLink.getAttribute('aria-current')).toBe('page');
  });

  test('shows Dashboard and user account trigger when authenticated', () => {
    authState.isLoggedIn = true;
    authState.user = {id: 1, name: 'Abebe'};

    renderWithProviders(<Header />, ['/blog']);

    expect(
      screen.getByRole('link', {name: 'Dashboard'}).getAttribute('href'),
    ).toBe('/dashboard');
    expect(screen.getByRole('button', {name: 'Account menu'})).toBeTruthy();
    expect(screen.queryByRole('link', {name: 'Sign in'})).toBeNull();
    expect(screen.queryByRole('link', {name: 'Get started'})).toBeNull();
  });

  test('opens the mobile drawer with expanded Features and grouped page links', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Header />, ['/']);

    await user.click(
      screen.getByRole('button', {name: 'Open navigation menu'}),
    );

    const mobileNav = screen.getByRole('navigation', {
      name: 'Mobile navigation',
    });
    expect(mobileNav).toBeTruthy();

    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('w-4/5');
    expect(dialog.className).not.toContain('w-full');

    const features = within(mobileNav).getByRole('button', {name: 'Features'});
    expect(features.getAttribute('aria-expanded')).toBe('true');
    const sell = within(mobileNav).getByRole('list', {name: 'Sell'});
    expect(
      within(sell)
        .getByRole('link', {name: /Online Courses/i})
        .getAttribute('href'),
    ).toBe('/features/courses');

    // Secondary legal/extra grid was removed as unnecessary mobile clutter.
    expect(screen.queryByRole('link', {name: 'Privacy Policy'})).toBeNull();
    expect(screen.queryByRole('link', {name: 'Terms of Service'})).toBeNull();
  });
});
