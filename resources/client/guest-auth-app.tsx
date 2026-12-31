import {CreatorConversionRoot} from '@app/application-root';
import {createApplicationRouteDiscovery} from '@app/application-route-discovery';
import {guestAuthEntryRoutes} from '@app/auth/app-auth-entry-routes';
import {
  CommonProvider,
  RootErrorElement,
  rootRouteMiddleware,
} from '@common/core/common-provider';
import {FullPageLoader} from '@ui/progress/full-page-loader';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {createBrowserRouter} from 'react-router';

/** Cold auth needs only auth routes. Discover canonical creator routes after
 * login, then the full graph on other destinations. Keep one router and its
 * providers for purchase/follow intents, workspace state and navigation. */
export function createGuestAuthRouter() {
  const entryRoutes = guestAuthEntryRoutes();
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
      patchRoutesOnNavigation: createApplicationRouteDiscovery(entryRoutes),
    },
  );
}

let router: ReturnType<typeof createGuestAuthRouter> | undefined;

export function GuestAuthApp() {
  router ??= createGuestAuthRouter();
  return <CommonProvider router={router} />;
}
