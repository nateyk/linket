import {adminRoutes} from '@app/admin/admin-routes';
import {CreatorConversionRoot} from '@app/application-root';
import {createApplicationRouteDiscovery} from '@app/application-route-discovery';
import {StorefrontHydrationFallback} from '@app/short-links/renderers/biolink-renderer/storefront-loading';
import {CommonProvider, RootErrorElement, rootRouteMiddleware} from '@common/core/common-provider';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {createBrowserRouter} from 'react-router';

export function createAdminRouter() {
  return createBrowserRouter(
    [{
      id: 'root',
      element: <CreatorConversionRoot />,
      errorElement: <RootErrorElement />,
      middleware: rootRouteMiddleware,
      hydrateFallbackElement: <StorefrontHydrationFallback />,
      children: adminRoutes,
    }],
    {
      basename: getBootstrapData().settings.html_base_uri,
      patchRoutesOnNavigation: createApplicationRouteDiscovery(adminRoutes),
    },
  );
}

let router: ReturnType<typeof createAdminRouter> | undefined;
export function AdminApp() {
  router ??= createAdminRouter();
  return <CommonProvider router={router} />;
}
