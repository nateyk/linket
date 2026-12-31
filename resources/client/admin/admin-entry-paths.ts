import type {BootstrapData} from '@ui/bootstrap-data/bootstrap-data';

/** Normal signed-in admin documents can boot their canonical route subtree.
 * Keep the complete application for guests, previews, custom base paths and
 * root-level legacy aliases. The admin route loader still owns permission. */
export function isAdminEntry(
  path: string,
  data: Pick<BootstrapData, 'user' | 'settings'>,
  insidePreview: boolean,
): boolean {
  return (
    !!data.user &&
    !insidePreview &&
    data.settings.html_base_uri === '/' &&
    /^\/admin(?:\/|$)/.test(path) &&
    !/^\/admin\/biolinks(?:\/|$)/.test(path)
  );
}
