import {CreatorConversionRoot} from '@app/application-root';
import {loadPublicBuyerRoute} from '@app/public-buyer-entry';
import {guestAuthEntryRoutes} from '@app/auth/app-auth-entry-routes';
import {StorefrontHydrationFallback} from '@app/short-links/renderers/biolink-renderer/storefront-loading';
import {
  CommonProvider,
  RootErrorElement,
  rootRouteMiddleware,
} from '@common/core/common-provider';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {createBrowserRouter, redirectDocument, type RouteObject} from 'react-router';

/** The server already resolved and authorized this exact public path. The
 * cold buyer route can render before admin or dashboard routes are downloaded.
 * Auth and subsequent known app navigation use the same providers and router. */
export function createPublicBuyerRouter() {
  const initialPath = window.location.pathname.replace(/\/+$/, '');
  const authRoutes = guestAuthEntryRoutes();
  const entryRoutes: RouteObject[] = [
    {
      path: initialPath,
      caseSensitive: true,
      lazy: () => loadPublicBuyerRoute(getBootstrapData().loaders),
    },
    ...authRoutes,
  ];
  let fullTreePatched = false;
  return createBrowserRouter(
    [{
      id: 'root',
      element: <CreatorConversionRoot />,
      errorElement: <RootErrorElement />,
      middleware: rootRouteMiddleware,
      hydrateFallbackElement: <StorefrontHydrationFallback />,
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
        const remaining = root.children
          .filter(route => !entryRoutes.some(entry => entry.path === route.path))
          .map(route => {
            // The original public bootstrap only describes initialPath. A
            // different server-rendered resource (or home) must get its own
            // authorized bootstrap, rather than displaying the first store.
            if (route.path === '/' || route.path === '*') {
              return {path: route.path, loader: ({request}: {request: Request}) => redirectDocument(request.url)};
            }
            return route;
          });
        patch('root', remaining);
        fullTreePatched = true;
      },
    },
  );
}

let router: ReturnType<typeof createPublicBuyerRouter> | undefined;
export function PublicBuyerApp() {
  router ??= createPublicBuyerRouter();
  return <CommonProvider router={router} />;
}
