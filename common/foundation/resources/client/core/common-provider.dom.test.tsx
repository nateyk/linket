/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import type {ReactNode} from 'react';
import {createMemoryRouter} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {CommonProvider, CommonProviders, RootErrorElement} from './common-provider';
import {queryClient} from '@common/http/query-client';
import {reloadCurrentRouteDocument} from '@common/http/errors/route-module-recovery';

vi.mock('@common/http/errors/route-module-recovery', async importOriginal => ({
  ...await importOriginal<typeof import('@common/http/errors/route-module-recovery')>(),
  reloadCurrentRouteDocument: vi.fn(),
}));

vi.mock('@app/site-config', () => ({SiteConfig: {}}));
vi.mock('@common/core/settings/base-site-config', () => ({BaseSiteConfig: {}}));
vi.mock('@common/auth/use-auth', () => ({auth: {}, useAuth: () => ({isLoggedIn: true})}));
vi.mock('@common/admin/settings/preview/settings-preview-listener', () => ({SettingsPreviewListener: () => null}));
vi.mock('@common/core/use-show-global-loading-bar', () => ({useShowGlobalLoadingBar: vi.fn()}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => <>{message}</>}));
vi.mock('@common/http/errors/parsed-api-error', () => ({apiErrorStatusIs: vi.fn()}));
vi.mock('@common/ui/cookie-notice/cookie-notice', () => ({CookieNotice: () => null}));
vi.mock('@common/ui/not-found-page/not-found-page', () => ({NotFoundPage: () => null}));
vi.mock('@shadcn/toast/toast', () => ({Toaster: () => null}));
vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({getBootstrapData: () => ({settings: {}})}));
vi.mock('@ui/overlays/store/dialog-store-outlet', () => ({DialogStoreOutlet: () => null}));
vi.mock('@ui/progress/top-progress-bar', () => ({TopProgressBar: class {hide() {}}}));
vi.mock('@ui/toast/toast-container', () => ({ToastContainer: () => null}));
vi.mock('@common/http/query-client', async () => {
  const {QueryClient} = await import('@tanstack/react-query');
  return {queryClient: new QueryClient()};
});
vi.mock('@common/core/color-scheme-provider', () => ({
  ColorSchemeProvider: ({children}: {children: ReactNode}) => <>{children}</>,
}));
vi.mock('@shadcn/tooltip/tooltip', () => ({
  Tooltip: {Provider: ({children}: {children: ReactNode}) => <>{children}</>},
}));
vi.mock('nuqs/adapters/react-router/v7', () => ({
  NuqsAdapter: ({children}: {children: ReactNode}) => <>{children}</>,
}));

describe('shared application providers', () => {
  afterEach(cleanup);

  it('renders the application router through the common provider wrapper', async () => {
    const router = createMemoryRouter([{path: '/', element: <h1>Application route</h1>}]);
    try {
      render(<CommonProvider router={router} />);
      expect(await screen.findByRole('heading', {name: 'Application route'})).toBeTruthy();
    } finally {
      router.dispose();
    }
  });

  it('revalidates a failed route without removing healthy cached data', async () => {
    const loader = vi.fn().mockRejectedValueOnce(new Error('temporary outage')).mockResolvedValue(null);
    queryClient.setQueryData(['healthy'], {value: 42});
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const router = createMemoryRouter([{
      path: '/', loader, element: <h1>Recovered screen</h1>, errorElement: <RootErrorElement />,
    }]);
    try {
      render(<CommonProvider router={router} />);
      expect(await screen.findByText('There was an issue loading this page')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', {name: 'Retry'}));
      expect(await screen.findByRole('heading', {name: 'Recovered screen'})).toBeTruthy();
      expect(loader).toHaveBeenCalledTimes(2);
      expect(queryClient.getQueryData(['healthy'])).toEqual({value: 42});
    } finally {
      router.dispose();
      consoleError.mockRestore();
      queryClient.clear();
    }
  });

  it('reloads the document on explicit Retry for a failed route module, rather than revalidating the cached import', async () => {
    const lazy = vi.fn().mockRejectedValue(new TypeError('Failed to fetch dynamically imported module: /build/assets/admin-layout-test.js'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const router = createMemoryRouter([{
      path: '/', lazy, errorElement: <RootErrorElement />,
    }]);
    try {
      render(<CommonProvider router={router} />);
      expect(await screen.findByText('There was an issue loading this page')).toBeTruthy();
      expect(reloadCurrentRouteDocument).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', {name: 'Reload page'})).toBeNull();
      fireEvent.click(screen.getByRole('button', {name: 'Retry'}));
      expect(reloadCurrentRouteDocument).toHaveBeenCalledTimes(1);
      expect(lazy).toHaveBeenCalledTimes(1);
    } finally {
      router.dispose();
      consoleError.mockRestore();
      vi.clearAllMocks();
    }
  });

  it('renders standalone public header content without adding a second router', () => {
    render(<CommonProviders><nav aria-label="Public header">Features</nav></CommonProviders>);
    expect(screen.getByRole('navigation', {name: 'Public header'})).toBeTruthy();
  });
});
