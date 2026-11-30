/** @vitest-environment jsdom */
import {cleanup, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, expect, test, vi} from 'vitest';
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

afterEach(() => {
  cleanup();
  state.dark = false;
  state.branding.logo_dark = 'images/logo-dark.svg';
  state.branding.logo_light = 'images/logo-light.svg';
});

test('portal header follows the active light or dark theme', () => {
  const {rerender} = render(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  const logo = () => screen.getByRole('link', {name: 'Linket'}).querySelector('img');
  expect(logo()?.getAttribute('src')).toBe('images/logo-dark.svg?v=linket-brand-2026');

  state.dark = true;
  rerender(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  expect(logo()?.getAttribute('src')).toBe('images/logo-light.svg?v=linket-brand-2026');
});

test('uses the available logo when the preferred theme logo is missing', () => {
  state.branding.logo_dark = '';
  const {rerender} = render(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  const logo = () => screen.getByRole('link', {name: 'Linket'}).querySelector('img');
  expect(logo()?.getAttribute('src')).toBe('images/logo-light.svg?v=linket-brand-2026');

  state.dark = true;
  state.branding.logo_dark = 'images/logo-dark.svg';
  state.branding.logo_light = '';
  rerender(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  expect(logo()?.getAttribute('src')).toBe('images/logo-dark.svg?v=linket-brand-2026');
});

test('shows the site name when no logo is configured', () => {
  state.branding.logo_dark = '';
  state.branding.logo_light = '';
  render(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  expect(screen.getByRole('link', {name: 'Linket'}).querySelector('img')).toBeNull();
});
