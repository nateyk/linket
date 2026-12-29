/** @vitest-environment jsdom */
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {LoginPage} from './login-page';

const mocks = vi.hoisted(() => ({mutate: vi.fn(), onTwoFactorChallenge: vi.fn()}));

vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({
    branding: {site_name: 'Linket', logo_light: '/light.svg', logo_dark: '/dark.svg'},
    registration: {disable: false},
    site: {demo: false},
    social: {
      google: {enable: true},
      compact_buttons: false,
    },
  }),
}));

vi.mock('@common/locale-switcher/locale-switcher', () => ({
  LocaleSwitcher: () => <button type="button">Choose language</button>,
}));

vi.mock('../requests/use-login', () => ({
  useLogin: () => ({
    isPending: false,
    mutate: mocks.mutate,
  }),
  useHandleLoginSuccess: () => vi.fn(),
}));

vi.mock('@common/auth/use-auth', () => ({
  useAuth: () => ({
    user: null,
    isLoggedIn: false,
    getRedirectUri: () => '/dashboard',
  }),
}));

beforeEach(() => {
  mocks.mutate.mockReset();
  mocks.onTwoFactorChallenge.mockReset();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => null);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderLogin(enableEmailCodeLogin?: boolean, path = '/login') {
  const client = new QueryClient({
    defaultOptions: {queries: {retry: false}, mutations: {retry: false}},
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <LoginPage
          onTwoFactorChallenge={mocks.onTwoFactorChallenge}
          enableEmailCodeLogin={enableEmailCodeLogin}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

test('renders clean typography, signup link below title, and balanced remember/forgot row', () => {
  const {container} = renderLogin();

  const heading = screen.getByRole('heading', {name: 'Login to your account'});
  expect(heading.className).toContain('font-bold');
  expect(screen.queryByText('Please enter your details to login.')).toBeNull();
  expect(screen.getByText(/Don't have an account\?/)).toBeTruthy();
  expect(screen.getByRole('link', {name: 'Sign up'}).getAttribute('href')).toBe('/register');
  expect(screen.getByRole('checkbox', {name: 'Remember me'})).toBeTruthy();
  expect(screen.queryByText('Remember me for 30 days')).toBeNull();
  expect(screen.getByRole('link', {name: 'Forgot password?'}).getAttribute('href')).toBe('/forgot-password');

  // AuthLayoutV2 enforces vertical gap between header, form, and footer content
  const formWrapper = container.querySelector('[data-slot="auth-form-content"]');
  expect(formWrapper?.className).toContain('flex');
  expect(formWrapper?.className).toContain('gap-5');
});

test('password field includes an accessible show/hide visibility toggle', () => {
  renderLogin();

  const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
  expect(passwordInput.type).toBe('password');

  const toggle = screen.getByRole('button', {name: 'Show password'});
  expect(toggle.getAttribute('aria-pressed')).toBe('false');

  fireEvent.click(toggle);
  expect(passwordInput.type).toBe('text');
  expect(screen.getByRole('button', {name: 'Hide password'}).getAttribute('aria-pressed')).toBe('true');

  fireEvent.click(screen.getByRole('button', {name: 'Hide password'}));
  expect(passwordInput.type).toBe('password');
});

test.each([
  '/login',
  '/login?return_to=%2Faccount%2Fpurchases%3Fsection%3Dorders',
  '/workspace/login',
])('hides email-code login by default on %s', path => {
  renderLogin(undefined, path);

  expect(screen.getByLabelText('Email Address')).toBeTruthy();
  expect(screen.getByLabelText('Password')).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Login'})).toBeTruthy();
  expect(screen.getByRole('link', {name: 'Forgot password?'})).toBeTruthy();
  expect(screen.queryByRole('button', {name: 'Continue with email'})).toBeNull();
  expect(screen.queryByRole('heading', {name: 'Continue with email'})).toBeNull();
  expect(screen.queryByRole('button', {name: 'Email me a sign-in code'})).toBeNull();
  expect(screen.getByRole('button', {name: 'Continue with google'})).toBeTruthy();
});

test('submits password login and preserves the two-factor challenge', async () => {
  renderLogin();

  fireEvent.change(screen.getByLabelText('Email Address'), {
    target: {value: 'buyer@example.com'},
  });
  fireEvent.change(screen.getByLabelText('Password'), {
    target: {value: 'example-password'},
  });
  fireEvent.click(screen.getByRole('button', {name: 'Login'}));

  await waitFor(() =>
    expect(mocks.mutate).toHaveBeenCalledWith(
      {email: 'buyer@example.com', password: 'example-password', remember: true},
      expect.objectContaining({onSuccess: expect.any(Function)}),
    ),
  );

  const [, options] = mocks.mutate.mock.calls[0];
  options.onSuccess({two_factor: true});
  expect(mocks.onTwoFactorChallenge).toHaveBeenCalledOnce();
});

test('offers the existing account login flow by email code when explicitly enabled', () => {
  renderLogin(true);

  fireEvent.click(screen.getByRole('button', {name: 'Continue with email'}));

  expect(screen.getByRole('heading', {name: 'Continue with email'})).toBeTruthy();
  expect(screen.getByLabelText('Email Address').getAttribute('id')).toBe(
    'email-login-email',
  );
  expect(screen.queryByLabelText('Password')).toBeNull();

  fireEvent.click(screen.getByRole('button', {name: 'Use password instead'}));
  expect(screen.getByLabelText('Password')).toBeTruthy();
});
