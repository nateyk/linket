/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import type {MouseEventHandler, ReactElement, ReactNode} from 'react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {SocialAuthSection} from './social-auth-section';

const mocks = vi.hoisted(() => ({
  settings: {} as any,
  loginWithSocial: vi.fn(),
  navigate: vi.fn(),
  getRedirectUri: vi.fn(() => '/dashboard'),
}));

vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => mocks.settings,
}));

vi.mock('@common/auth/use-auth', () => ({
  useAuth: () => ({getRedirectUri: mocks.getRedirectUri}),
}));

vi.mock('@common/ui/navigation/use-navigate', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('@common/auth/requests/use-social-login', () => ({
  useSocialLogin: () => ({
    loginWithSocial: mocks.loginWithSocial,
    requestingPassword: false,
    setIsRequestingPassword: vi.fn(),
  }),
}));

vi.mock('@shadcn/button/button', () => ({
  Button: ({
    children,
    disabled,
    onClick,
  }: {
    children?: ReactNode;
    disabled?: boolean;
    onClick?: MouseEventHandler<HTMLButtonElement>;
  }) => (
    <button type="button" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  ),
}));

vi.mock('@shadcn/dialog/dialog', () => ({
  Dialog: {
    Root: ({open, children}: {open?: boolean; children?: ReactNode}) =>
      open ? <>{children}</> : null,
  },
}));

vi.mock('@shadcn/tooltip/tooltip', () => ({
  Tooltip: {
    Root: ({children}: {children?: ReactNode}) => <>{children}</>,
    Trigger: ({
      render,
      children,
    }: {
      render: ReactElement<any>;
      children?: ReactNode;
    }) => (
      <button
        type="button"
        disabled={render.props.disabled}
        onClick={render.props.onClick}
      >
        {children}
      </button>
    ),
    Content: ({children}: {children?: ReactNode}) => <>{children}</>,
  },
}));

beforeEach(() => {
  mocks.settings = {
    social: {
      google: {enable: true},
      facebook: {enable: true},
      twitter: {enable: true},
      envato: {enable: true},
      compact_buttons: false,
    },
  };
  mocks.loginWithSocial.mockReset().mockResolvedValue({status: 'SUCCESS'});
  mocks.navigate.mockReset();
  mocks.getRedirectUri.mockReset().mockReturnValue('/dashboard');
});

afterEach(() => cleanup());

test('disables every social signup button until Terms are accepted', () => {
  render(
    <SocialAuthSection
      dividerMessage="or"
      requireTermsAcceptance
      termsAccepted={false}
    />,
  );

  const buttons = screen.getAllByRole('button');
  expect(buttons).toHaveLength(4);
  expect(buttons.every(button => (button as HTMLButtonElement).disabled)).toBe(true);
});

test('passes Terms acceptance to social signup and navigates after success', async () => {
  render(
    <SocialAuthSection
      dividerMessage="or"
      requireTermsAcceptance
      termsAccepted
    />,
  );

  fireEvent.click(screen.getByRole('button', {name: /Continue with google/i}));

  await waitFor(() => {
    expect(mocks.loginWithSocial).toHaveBeenCalledWith('google', true);
  });
  expect(mocks.navigate).toHaveBeenCalledWith('/dashboard', {replace: true});
});

test('keeps compact provider buttons disabled before Terms acceptance', () => {
  mocks.settings.social.compact_buttons = true;

  render(
    <SocialAuthSection
      dividerMessage="or"
      requireTermsAcceptance
      termsAccepted={false}
    />,
  );

  const buttons = screen.getAllByRole('button');
  expect(buttons).toHaveLength(4);
  expect(buttons.every(button => (button as HTMLButtonElement).disabled)).toBe(true);
});

test('keeps social sign-in available when Terms acceptance is not required', async () => {
  render(<SocialAuthSection dividerMessage="or" />);

  fireEvent.click(screen.getByRole('button', {name: /Continue with google/i}));

  await waitFor(() => {
    expect(mocks.loginWithSocial).toHaveBeenCalledWith('google', false);
  });
});
