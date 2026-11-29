/** @vitest-environment jsdom */
import {cleanup, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, expect, test, vi} from 'vitest';
import {brandingLogoUrl} from './branding-logo-url';
import {Logo} from './logo';

const state = vi.hoisted(() => ({
  dark: false,
  branding: {
    site_name: 'Linket',
    logo_dark: 'images/logo-dark.svg',
    logo_light: 'images/logo-light.svg',
    logo_dark_mobile: 'images/mobile-logo-dark.svg',
    logo_light_mobile: 'images/mobile-logo-light.svg',
  },
}));

vi.mock('@common/auth/use-auth', () => ({
  useAuth: () => ({getRedirectUri: () => '/dashboard'}),
}));
vi.mock('@ui/settings/use-settings', () => ({useSettings: () => ({branding: state.branding})}));
vi.mock('@ui/themes/use-is-dark-mode', () => ({useIsDarkMode: () => state.dark}));
vi.mock('@ui/i18n/use-trans', () => ({useTrans: () => ({trans: ({message}: {message: string}) => message})}));
vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({
  getBootstrapData: () => ({settings: {base_url: 'https://linket.test', asset_url: ''}}),
}));

afterEach(() => {
  cleanup();
  state.dark = false;
  state.branding.logo_light = 'images/logo-light.svg';
});

test('loads refreshed light and dark brand logos for the matching theme', () => {
  const {container, rerender} = render(<MemoryRouter><Logo /></MemoryRouter>);
  expect(screen.getByRole('link', {name: 'Linket'}).querySelector('img')?.getAttribute('src'))
    .toBe('https://linket.test/images/logo-dark.svg?v=linket-brand-2026');
  expect(container.querySelector('source[media="(max-width: 768px)"]')?.getAttribute('srcset'))
    .toBe('https://linket.test/images/mobile-logo-dark.svg?v=linket-brand-2026');

  state.dark = true;
  rerender(<MemoryRouter><Logo /></MemoryRouter>);
  expect(screen.getByRole('link', {name: 'Linket'}).querySelector('img')?.getAttribute('src'))
    .toBe('https://linket.test/images/logo-light.svg?v=linket-brand-2026');
  expect(container.querySelector('source[media="(max-width: 768px)"]')?.getAttribute('srcset'))
    .toBe('https://linket.test/images/mobile-logo-light.svg?v=linket-brand-2026');
});

test('keeps administrator-provided logo URLs unchanged', () => {
  state.dark = true;
  state.branding.logo_light = 'https://cdn.example.test/custom-logo.svg?revision=7';
  render(<MemoryRouter><Logo logoType="wide" /></MemoryRouter>);
  expect(screen.getByRole('link', {name: 'Linket'}).querySelector('img')?.getAttribute('src'))
    .toBe('https://cdn.example.test/custom-logo.svg?revision=7');
});

test('handles missing logo URLs without generating an asset URL', () => {
  expect(brandingLogoUrl()).toBeUndefined();
  expect(brandingLogoUrl(null)).toBeUndefined();
  expect(brandingLogoUrl('')).toBeUndefined();
});
