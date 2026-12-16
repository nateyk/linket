/** @vitest-environment jsdom */
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {act, cleanup, renderHook} from '@testing-library/react';
import type {ReactNode} from 'react';
import {afterEach, expect, test, vi} from 'vitest';
import {useSocialLogin} from './use-social-login';

vi.mock('@common/auth/auth-queries', () => ({
  disconnectSocialOptions: () => ({mutationFn: vi.fn()}),
}));

vi.mock('@common/http/errors/show-http-error-toast', () => ({
  showHttpErrorToast: vi.fn(),
}));

vi.mock('@ui/i18n/use-trans', () => ({
  useTrans: () => ({trans: ({message}: {message: string}) => message}),
}));

vi.mock('@ui/toast/toast', () => ({toast: {danger: vi.fn()}}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('adds the Terms flag only when signup acceptance was passed', async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      addEventListener() {}
      removeEventListener() {}
    },
  );

  const popups: Array<{closed: boolean}> = [];
  const openWindow = vi.spyOn(window, 'open').mockImplementation(() => {
    const popup = {closed: false};
    popups.push(popup);
    return popup as unknown as Window;
  });
  const client = new QueryClient();
  const wrapper = ({children}: {children: ReactNode}) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const {result, unmount} = renderHook(() => useSocialLogin(), {wrapper});

  const finishPopup = async (expectedUrl: string) => {
    const login = result.current.loginWithSocial('google', expectedUrl.includes('?'));
    expect(openWindow).toHaveBeenLastCalledWith(
      expectedUrl,
      'Authenticate Account',
      expect.any(String),
    );

    popups.at(-1)!.closed = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
      await login;
    });
  };

  await finishPopup('auth/social/google/login?accept_terms=1');

  const loginWithoutAcceptance = result.current.loginWithSocial('google');
  expect(openWindow).toHaveBeenLastCalledWith(
    'auth/social/google/login',
    'Authenticate Account',
    expect.any(String),
  );
  popups.at(-1)!.closed = true;
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
    await loginWithoutAcceptance;
  });

  unmount();
});
