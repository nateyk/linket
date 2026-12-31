import {CreatorConversionRoot} from '@app/application-root';
import {guestAuthEntryRoutes} from '@app/auth/app-auth-entry-routes';
import {
  CommonProvider,
  RootErrorElement,
  rootRouteMiddleware,
} from '@common/core/common-provider';
import {FullPageLoader} from '@ui/progress/full-page-loader';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {createBrowserRouter} from 'react-router';

/**
 * A cold guest auth visit only needs auth routes. Discover the canonical route
 * tree on the first non-auth navigation instead of gating login on unrelated
 * dashboard, admin, billing and storefront imports. Keep the same router,
 * providers and middleware so login success, intended destinations and
 * ongoing purchase/follow intents never need to hand off to a fresh document.
 */
export function createGuestAuthRouter() {
  const entryRoutes = guestAuthEntryRoutes();
  let fullTreePatched = false;
  return createBrowserRouter(
    [{
      id: 'root',
      element: <CreatorConversionRoot />,
      errorElement: <RootErrorElement />,
      middleware: rootRouteMiddleware,
      hydrateFallbackElement: <FullPageLoader screen />,
      children: entryRoutes,
    }],
    {
      basename: getBootstrapData().settings.html_base_uri,
      async patchRoutesOnNavigation({patch, signal}) {
        if (fullTreePatched) return;
        const {appRoutes} = await import('@app/app-router');
        if (signal.aborted || fullTreePatched) return;
        const root = appRoutes.find(route => route.id === 'root');
        if (!root?.children) throw new Error('Application route tree is unavailable');
        const remainingRoutes = root.children.filter(
          route => !entryRoutes.some(entry => entry.path === route.path),
      );
      patch('root', remainingRoutes);
      fullTreePatched = true;
    },
  },
  );
}

let router: ReturnType<typeof createGuestAuthRouter> | undefined;

export function GuestAuthApp() {
  router ??= createGuestAuthRouter();
  return <CommonProvider router={router} />;
}
