import {isAccountPurchasesPath, rememberPurchaseReturn} from '@app/digital-products/public/account-purchases-paths';
import {SiteConfig} from '@app/site-config';
import {SettingsPreviewListener} from '@common/admin/settings/preview/settings-preview-listener';
import {auth, useAuth} from '@common/auth/use-auth';
import {ColorSchemeProvider} from '@common/core/color-scheme-provider';
import {BaseSiteConfig} from '@common/core/settings/base-site-config';
import {SiteConfigContext} from '@common/core/settings/site-config-context';
import {useShowGlobalLoadingBar} from '@common/core/use-show-global-loading-bar';
import {
  claimAutomaticRouteReload,
  isRouteModuleLoadError,
  reloadCurrentRouteDocument,
  shouldAutomaticallyReloadRoute,
} from '@common/http/errors/route-module-recovery';
import {PageErrorMessage} from '@common/http/errors/page-error-message';
import {apiErrorStatusIs} from '@common/http/errors/parsed-api-error';
import {queryClient} from '@common/http/query-client';
import {CookieNotice} from '@common/ui/cookie-notice/cookie-notice';
import {NotFoundPage} from '@common/ui/not-found-page/not-found-page';
import {Toaster} from '@shadcn/toast/toast';
import {Tooltip} from '@shadcn/tooltip/tooltip';
import {QueryClientProvider} from '@tanstack/react-query';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {DialogStoreOutlet} from '@ui/overlays/store/dialog-store-outlet';
import {TopProgressBar} from '@ui/progress/top-progress-bar';
import {ToastContainer} from '@ui/toast/toast-container';
import deepMerge from 'deepmerge';
import {isAxiosError} from 'axios';
import {domAnimation, LazyMotion} from 'framer-motion';
import {NuqsAdapter} from 'nuqs/adapters/react-router/v7';
import {Fragment, type ReactNode, useEffect, useState} from 'react';
import {
  createBrowserRouter,
  MiddlewareFunction,
  Navigate,
  Outlet,
  redirect,
  RouterProvider,
  ScrollRestoration,
  useLocation,
  useNavigation,
  useRouteError,
  useRevalidator,
} from 'react-router';

const mergedConfig = deepMerge(BaseSiteConfig, SiteConfig);

type Router = ReturnType<typeof createBrowserRouter>;

interface Props {
  router: Router;
}
export function CommonProviders({children}: {children: ReactNode}) {
  return (
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domAnimation}>
        <SiteConfigContext.Provider value={mergedConfig}>
          <ColorSchemeProvider>
            <Tooltip.Provider>
              <NuqsAdapter>
                {children}
              </NuqsAdapter>
            </Tooltip.Provider>
          </ColorSchemeProvider>
        </SiteConfigContext.Provider>
      </LazyMotion>
    </QueryClientProvider>
  );
}

export function CommonProvider({router}: Props) {
  return (
    <CommonProviders>
      <RouterProvider router={router} useTransitions />
    </CommonProviders>
  );
}

// The error boundary replaces this route tree. Remember the last committed
// pathname so an import failure *on* an existing editor is never mistaken for
// a navigation between read-only screens.
let lastCommittedPath: string | undefined;

export function RootRoute() {
  const {pathname} = useLocation();
  useEffect(() => {
    lastCommittedPath = pathname;
  }, [pathname]);

  return (
    <Fragment>
      <GlobalTopLoadingBar />
      <Outlet />
      <SettingsPreviewListener />
      <CookieNotice />
      <ToastContainer />
      <Toaster />
      <DialogStoreOutlet />
      <ScrollRestoration />
    </Fragment>
  );
}

export function RootErrorElement() {
  const [bar] = useState(() => new TopProgressBar());
  const {isLoggedIn} = useAuth();
  const error = useRouteError();
  const {pathname} = useLocation();
  const revalidator = useRevalidator();
  const moduleLoadFailed = isRouteModuleLoadError(error);
  const retryRoute = () => {
    // Chromium caches a failed dynamic ES module import in the current
    // document. A router revalidation cannot reliably fetch it again.
    // A full reload obtains a new module map and fresh release manifest.
    if (moduleLoadFailed) {
      reloadCurrentRouteDocument();
      return;
    }
    // Remove only failed, inactive queries without usable data. Preserve
    // other screens' cache and avoid cancelling healthy in-flight requests.
    queryClient.removeQueries({
      predicate: query =>
        query.getObserversCount() === 0 &&
        query.state.status === 'error' &&
        query.state.data === undefined,
    });
    return revalidator.revalidate();
  };

  // hide loading bar on error page
  useEffect(() => {
    bar.hide();
  }, [bar]);

  useEffect(() => {
    console.error(error);
    // React Router handles loader errors itself, so React's root error
    // callbacks do not necessarily see them. Report only a sanitized
    // category and HTTP status, never Axios config, URLs or response bodies.
    if (!getBootstrapData().settings.logging?.sentry_public || !import.meta.env.PROD) return;
    const status = isAxiosError(error) ? error.response?.status : undefined;
    if (status && status < 500) return;
    if (apiErrorStatusIs(error, 404) || apiErrorStatusIs(error, 401) || apiErrorStatusIs(error, 403)) return;
    const category = moduleLoadFailed ? 'route_module' : isAxiosError(error) ? (status ? 'server' : 'network') : 'route';
    void import('@sentry/react').then(Sentry => {
      Sentry.captureMessage('Application route failed to load', {
        level: 'error',
        tags: {category, http_status: status ? String(status) : 'none'},
      });
    }).catch(() => {});
  }, [error, moduleLoadFailed]);

  useEffect(() => {
    // One automatic fresh-document attempt is allowed only for the specific
    // read-only navigations affected by the production incident. A failed
    // import within an editor, when offline, or any subsequent failure stays
    // behind an explicit Retry action. Never bypass the existing form guards.
    if (
      moduleLoadFailed &&
      isLoggedIn &&
      window.location.pathname === pathname &&
      navigator.onLine &&
      shouldAutomaticallyReloadRoute(lastCommittedPath, pathname) &&
      claimAutomaticRouteReload()
    ) {
      reloadCurrentRouteDocument();
    }
  }, [moduleLoadFailed, isLoggedIn, pathname]);

  if (apiErrorStatusIs(error, 404)) {
    return <NotFoundPage />;
  }

  if (
    (apiErrorStatusIs(error, 401) || apiErrorStatusIs(error, 403)) &&
    !isLoggedIn
  ) {
    return <Navigate to="/login" replace />;
  }

  return <PageErrorMessage onRetry={retryRoute} showReload={!moduleLoadFailed} />;
}

export const rootRouteMiddleware: MiddlewareFunction[] = [
  ({pattern, request}) => {
    if (
      pattern !== '/verify-email' &&
      auth.user &&
      getBootstrapData().settings?.require_email_confirmation &&
      !auth.user?.email_verified_at
    ) {
      const url = new URL(request.url);
      if (isAccountPurchasesPath(url.pathname)) rememberPurchaseReturn(url.pathname + url.search);
      throw redirect('/verify-email');
    }

    if (pattern !== '/suspended' && auth.user?.banned_at) {
      throw redirect('/suspended');
    }
  },
];

export function GlobalTopLoadingBar() {
  const {state} = useNavigation();

  // only start showing loader after 50ms, this will prevent it from showing on most js chunk fetches
  useShowGlobalLoadingBar({isLoading: state === 'loading', delay: 80});

  return null;
}
