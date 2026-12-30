/**
 * @vitest-environment jsdom
 */
import {ColorSchemeContext} from '@common/core/color-scheme-provider';
import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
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
      screen.getByRole('link', {name: 'Start free'}).getAttribute('href'),
    ).toBe('/register');
    expect(screen.queryByRole('link', {name: 'Dashboard'})).toBeNull();
    expect(screen.queryByRole('link', {name: 'My Portal'})).toBeNull();
    expect(screen.queryByRole('link', {name: /Creator Stories/i})).toBeNull();
    expect(screen.queryByRole('link', {name: /Contact Us/i})).toBeNull();
    expect(screen.getByRole('link', {name: /^Blog/i})).toBeTruthy();
  });

  test('keeps Amharic when an anonymous guide visitor signs in or registers', () => {
    renderWithProviders(<Header />, ['/am/features/courses']);
    expect(screen.getByRole('link', {name: 'Start free'}).getAttribute('href')).toBe('/register?lang=am');
    expect(screen.getByRole('link', {name: 'Sign in'}).getAttribute('href')).toBe('/login?lang=am');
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
        '/hc',
        '/blog',
        '/pricing',
        '/contact',
      ]);
      expect(within(nav).queryByRole('list', {name: 'More'})).toBeNull();
    },
  );

  test.each([
    {reducedMotion: false, behavior: 'smooth'},
    {reducedMotion: true, behavior: 'auto'},
  ])('scrolls to the homepage resource with $behavior motion', ({reducedMotion, behavior}) => {
    renderWithProviders(
      <>
        <Header />
        <div id="from-your-first-idea-to-your-first-sale" />
      </>,
      ['/'],
    );
    const target = document.getElementById('from-your-first-idea-to-your-first-sale')!;
    const scrollIntoView = vi.fn();
    Object.defineProperty(target, 'scrollIntoView', {value: scrollIntoView});
    const matchMedia = vi.fn((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' && reducedMotion,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    vi.stubGlobal('matchMedia', matchMedia);
    try {
      const nav = screen.getByRole('navigation', {name: 'Main navigation'});
      const link = within(nav).getByRole('link', {name: /How It Works/i});
      link.focus();
      expect(fireEvent.click(link)).toBe(false);
      expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).toHaveBeenCalledWith({
        behavior,
        block: 'start',
      });
      expect(document.activeElement).not.toBe(link);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test.each([
    {pathname: '/', modifiers: {ctrlKey: true}},
    {pathname: '/', modifiers: {metaKey: true}},
    {pathname: '/blog', modifiers: {}},
  ])('preserves native resource navigation from $pathname ($modifiers)', ({pathname, modifiers}) => {
    renderWithProviders(
      <>
        <Header />
        <div id="from-your-first-idea-to-your-first-sale" />
      </>,
      [pathname],
    );
    const target = document.getElementById('from-your-first-idea-to-your-first-sale')!;
    const scrollIntoView = vi.fn();
    Object.defineProperty(target, 'scrollIntoView', {value: scrollIntoView});
    const nav = screen.getByRole('navigation', {name: 'Main navigation'});
    const link = within(nav).getByRole('link', {name: /How It Works/i});
    expect(link.getAttribute('href')).toBe('/#from-your-first-idea-to-your-first-sale');

    // Observe the event after React's handler, then cancel the browser's
    // default action because jsdom cannot perform document navigation.
    const observeNativeNavigation = vi.fn((event: Event) => {
      expect(event.defaultPrevented).toBe(false);
      event.preventDefault();
    });
    document.addEventListener('click', observeNativeNavigation, {once: true});
    try {
      fireEvent.click(link, modifiers);
      expect(observeNativeNavigation).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('click', observeNativeNavigation);
    }
  });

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
    expect(screen.queryByRole('link', {name: 'My Portal'})).toBeNull();
    expect(screen.queryByRole('link', {name: 'Sign in'})).toBeNull();
    expect(screen.queryByRole('link', {name: 'Start free'})).toBeNull();
  });

  test('opens mobile navigation with feature drill-in tabs and resource links', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Header />, ['/']);

    await user.click(
      screen.getByRole('button', {name: 'Open navigation menu'}),
    );

    const mobileNav = screen.getByRole('navigation', {
      name: 'Mobile navigation',
    });
    expect(within(mobileNav).queryByRole('link', {name: 'About Linket'})).toBeNull();
    expect(within(mobileNav).queryByRole('link', {name: 'My Portal'})).toBeNull();
    expect(within(mobileNav).getByRole('link', {name: 'Pricing'})).toBeTruthy();
    expect(within(mobileNav).getByRole('link', {name: 'Contact'})).toBeTruthy();
    expect(mobileNav).toBeTruthy();

    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('w-4/5');
    expect(dialog.className).not.toContain('w-full');

    expect(
      within(mobileNav).queryByRole('list', {name: 'Sell'}),
    ).toBeNull();
    await user.click(
      within(mobileNav).getByRole('button', {name: 'Features'}),
    );

    expect(
      within(mobileNav).getByRole('heading', {name: 'Features'}),
    ).toBeTruthy();
    const featureTabs = within(mobileNav).getByRole('tablist', {
      name: 'Features',
    });
    const sellTab = within(featureTabs).getByRole('tab', {name: 'Sell'});
    const growTab = within(featureTabs).getByRole('tab', {name: 'Grow'});
    expect(sellTab.getAttribute('aria-selected')).toBe('true');
    expect(growTab.getAttribute('aria-selected')).toBe('false');
    const sell = within(mobileNav).getByRole('list', {name: 'Sell'});
    expect(
      within(sell)
        .getByRole('link', {name: /Online Courses/i})
        .getAttribute('href'),
    ).toBe('/features/courses');

    await user.click(growTab);
    expect(sellTab.getAttribute('aria-selected')).toBe('false');
    expect(growTab.getAttribute('aria-selected')).toBe('true');
    expect(within(mobileNav).queryByRole('list', {name: 'Sell'})).toBeNull();
    const grow = within(mobileNav).getByRole('list', {name: 'Grow'});
    expect(
      within(grow)
        .getByRole('link', {name: /Storefront Builder/i})
        .getAttribute('href'),
    ).toBe('/features/storefront-builder');

    await user.click(within(mobileNav).getByRole('button', {name: 'Back'}));
    expect(
      within(mobileNav).getByRole('button', {name: 'Features'}),
    ).toBeTruthy();
    expect(within(mobileNav).queryByRole('list', {name: 'Grow'})).toBeNull();

    await user.click(
      within(mobileNav).getByRole('button', {name: 'Features'}),
    );
    expect(
      within(mobileNav)
        .getByRole('tab', {name: 'Sell'})
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(
      within(mobileNav)
        .getByRole('tab', {name: 'Grow'})
        .getAttribute('aria-selected'),
    ).toBe('false');
    await user.click(within(mobileNav).getByRole('button', {name: 'Back'}));

    await user.click(within(mobileNav).getByRole('button', {name: 'Resources'}));
    expect(
      within(mobileNav).getByRole('heading', {name: 'Resources'}),
    ).toBeTruthy();
    expect(
      within(mobileNav).getByRole('link', {name: /How It Works/i}),
    ).toBeTruthy();
    expect(
      within(mobileNav).getByRole('link', {name: /Help Center/i}),
    ).toBeTruthy();
    expect(
      within(mobileNav).getByRole('link', {name: /^Blog/i}),
    ).toBeTruthy();
    expect(within(mobileNav).queryByRole('link', {name: /Creator Stories/i})).toBeNull();
    expect(within(mobileNav).queryByRole('link', {name: /Contact Us/i})).toBeNull();

    // Secondary legal/extra grid was removed as unnecessary mobile clutter.
    expect(screen.queryByRole('link', {name: 'Privacy Policy'})).toBeNull();
    expect(screen.queryByRole('link', {name: 'Terms of Service'})).toBeNull();
  });
});
