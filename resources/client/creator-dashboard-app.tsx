import {CreatorConversionRoot} from '@app/application-root';
import {createApplicationRouteDiscovery} from '@app/application-route-discovery';
import {creatorDashboardEntryRoutes} from '@app/dashboard/creator-dashboard-entry-routes';
import {StorefrontHydrationFallback} from '@app/short-links/renderers/biolink-renderer/storefront-loading';
import {CommonProvider, RootErrorElement, rootRouteMiddleware} from '@common/core/common-provider';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {createBrowserRouter} from 'react-router';

export function createCreatorDashboardRouter() {
  return createBrowserRouter(
    [{
      id: 'root',
      element: <CreatorConversionRoot />,
      errorElement: <RootErrorElement />,
      middleware: rootRouteMiddleware,
      hydrateFallbackElement: <StorefrontHydrationFallback />,
      children: creatorDashboardEntryRoutes,
    }],
    {
      basename: getBootstrapData().settings.html_base_uri,
      patchRoutesOnNavigation: createApplicationRouteDiscovery(creatorDashboardEntryRoutes),
    },
  );
}

let router: ReturnType<typeof createCreatorDashboardRouter> | undefined;
export function CreatorDashboardApp() {
  router ??= createCreatorDashboardRouter();
  return <CommonProvider router={router} />;
}
