/** @vitest-environment jsdom */
import {cleanup, render, screen} from '@testing-library/react';
import type {ReactNode} from 'react';
import {createMemoryRouter} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {CommonProvider, CommonProviders} from './common-provider';

vi.mock('@app/site-config', () => ({SiteConfig: {}}));
vi.mock('@common/core/settings/base-site-config', () => ({BaseSiteConfig: {}}));
vi.mock('@common/auth/use-auth', () => ({auth: {}, useAuth: vi.fn()}));
vi.mock('@common/admin/settings/preview/settings-preview-listener', () => ({SettingsPreviewListener: () => null}));
vi.mock('@common/core/use-show-global-loading-bar', () => ({useShowGlobalLoadingBar: vi.fn()}));
vi.mock('@common/http/errors/page-error-message', () => ({PageErrorMessage: () => null}));
vi.mock('@common/http/errors/parsed-api-error', () => ({apiErrorStatusIs: vi.fn()}));
vi.mock('@common/ui/cookie-notice/cookie-notice', () => ({CookieNotice: () => null}));
vi.mock('@common/ui/not-found-page/not-found-page', () => ({NotFoundPage: () => null}));
vi.mock('@shadcn/toast/toast', () => ({Toaster: () => null}));
vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({getBootstrapData: () => ({settings: {}})}));
vi.mock('@ui/overlays/store/dialog-store-outlet', () => ({DialogStoreOutlet: () => null}));
vi.mock('@ui/progress/top-progress-bar', () => ({TopProgressBar: vi.fn()}));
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

  it('renders standalone public header content without adding a second router', () => {
    render(<CommonProviders><nav aria-label="Public header">Features</nav></CommonProviders>);
    expect(screen.getByRole('navigation', {name: 'Public header'})).toBeTruthy();
  });
});
