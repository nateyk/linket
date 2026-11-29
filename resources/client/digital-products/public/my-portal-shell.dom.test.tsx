/** @vitest-environment jsdom */
import {cleanup, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, expect, test, vi} from 'vitest';
import {MyPortalShell} from './my-portal-shell';

const state = vi.hoisted(() => ({dark: false}));
vi.mock('@ui/themes/use-is-dark-mode', () => ({useIsDarkMode: () => state.dark}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({branding: {
    site_name: 'Linket',
    logo_dark: 'images/logo-dark.svg',
    logo_light: 'images/logo-light.svg',
  }}),
}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => <>{message}</>}));

afterEach(() => {cleanup(); state.dark = false;});

test('portal header follows the active light or dark theme', () => {
  const {rerender} = render(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  const logo = () => screen.getByRole('link', {name: 'Linket'}).querySelector('img');
  expect(logo()?.getAttribute('src')).toBe('images/logo-dark.svg?v=linket-brand-2026');

  state.dark = true;
  rerender(<MemoryRouter><MyPortalShell>Content</MyPortalShell></MemoryRouter>);
  expect(logo()?.getAttribute('src')).toBe('images/logo-light.svg?v=linket-brand-2026');
});
