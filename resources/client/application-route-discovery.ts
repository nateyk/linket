import {isCreatorDashboardEntry} from '@app/dashboard/dashboard-entry-paths';
import {getSettingsPreviewMode} from '@common/admin/settings/preview/use-settings-preview-mode';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {matchRoutes, type RouteObject, type createBrowserRouter} from 'react-router';

type DiscoverRoutes = NonNullable<
  NonNullable<Parameters<typeof createBrowserRouter>[1]>['patchRoutesOnNavigation']
>;

/** Expand the same router in place; never duplicate route declarations or
 * bypass the canonical root/dashboard authorization and workspace middleware. */
export function createApplicationRouteDiscovery(initialRoutes: RouteObject[]): DiscoverRoutes {
  const knownPaths = new Set(initialRoutes.map(route => route.path));
  let fullTreePatched = false;

  return async ({path, patch, signal}) => {
    if (fullTreePatched) return;

    if (isCreatorDashboardEntry(path, getBootstrapData(), getSettingsPreviewMode().isInsideSettingsPreview)) {
      const {creatorDashboardEntryRoutes} = await import('@app/dashboard/creator-dashboard-entry-routes');
      if (signal.aborted || fullTreePatched) return;

      // React Router also requests discovery for dynamic segments in known
      // routes. A matching canonical dashboard route needs no admin graph.
      if (matchRoutes(creatorDashboardEntryRoutes, path)) {
        const missing = creatorDashboardEntryRoutes.filter(route => !knownPaths.has(route.path));
        if (missing.length) {
          patch('root', missing);
          missing.forEach(route => knownPaths.add(route.path));
        }
        return;
      }
    }

    const {appRoutes} = await import('@app/app-router');
    if (signal.aborted || fullTreePatched) return;
    const root = appRoutes.find(route => route.id === 'root');
    if (!root?.children) throw new Error('Application route tree is unavailable');
    patch('root', root.children.filter(route => !knownPaths.has(route.path)));
    fullTreePatched = true;
  };
}
