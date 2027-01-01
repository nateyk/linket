import type {BootstrapData} from '@ui/bootstrap-data/bootstrap-data';

/** Only server-resolved, ordinary guest storefront/detail routes can start
 * without the full router. Protected, private preview, custom-domain root,
 * payment-return and unknown routes deliberately retain their existing path. */
export function isPublicBuyerEntry(
  path: string,
  search: string,
  data: Pick<BootstrapData, 'user' | 'loaders' | 'settings'>,
  insideSettingsPreview: boolean,
): boolean {
  if (
    data.user || insideSettingsPreview ||
    new URLSearchParams(search).has('preview') ||
    data.settings.html_base_uri !== '/' ||
    data.loaders?.digitalProductOrderSuccessPage
  ) return false;

  const loaders = data.loaders;
  const store = loaders?.linkeablePage;
  if (store?.lockedDetail || store?.data.password) return false;
  // Literal path segments only: never let a server-provided slug become a
  // React Router pattern. Other/custom roots continue through the full app.
  if (/^\/[A-Za-z0-9_-]+\/?$/.test(path)) {
    return store?.data.model_type === 'biolink';
  }
  if (/^\/[A-Za-z0-9_-]+\/products\/\d+\/?$/.test(path)) {
    return !!loaders?.digitalProductPage;
  }
  if (/^\/[A-Za-z0-9_-]+\/services\/[A-Za-z0-9_-]+\/?$/.test(path)) {
    return !!loaders?.servicePage;
  }
  return false;
}

/** Shared by cold startup and the router. Keep separate awaited imports so
 * the Vite preload dependency list never expands to unrelated buyer routes. */
export async function loadPublicBuyerRoute(loaders: BootstrapData['loaders']) {
  if (loaders?.digitalProductPage) {
    return await import('@app/digital-products/public/public-product-entry-page');
  }
  if (loaders?.servicePage) {
    return await import('@app/services/public/public-service-entry-page');
  }
  return await import('@app/short-links/public-storefront-entry-page');
}
