import type {BootstrapData} from '@ui/bootstrap-data/bootstrap-data';

export function isCreatorDashboardPath(path: string): boolean {
  return /^\/dashboard(?:\/|$)/.test(path);
}

/** Restricted to normal, signed-in creator entry documents. The canonical
 * dashboard route middleware still owns authorization and workspace setup. */
export function isCreatorDashboardEntry(
  path: string,
  data: Pick<BootstrapData, 'user' | 'settings'>,
  insidePreview: boolean,
): boolean {
  return (
    !!data.user &&
    !insidePreview &&
    data.settings.html_base_uri === '/' &&
    isCreatorDashboardPath(path)
  );
}
