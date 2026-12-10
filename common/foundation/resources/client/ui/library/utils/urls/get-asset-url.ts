import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {isAbsoluteUrl} from '@ui/utils/urls/is-absolute-url';

const publicImagePath = /^(?:images\/|favicon\/|favicon\.svg$|favicon-dark\.svg$|favicon\.ico$)/i;

export function getPublicImageUrl(url: string): string | undefined {
  const settings = getBootstrapData()?.settings;
  const appUrl = settings?.base_url || globalThis.location?.origin;
  if (!appUrl) return undefined;

  try {
    const base = new URL(appUrl);
    const parsed = new URL(url, base);
    const isExternalAbsoluteUrl =
      (isAbsoluteUrl(url) || url.startsWith('//')) && parsed.origin !== base.origin;

    if (isExternalAbsoluteUrl) {
      return undefined;
    }

    const path = parsed.pathname.replace(/^\/+/, '');
    if (!publicImagePath.test(path)) {
      return undefined;
    }

    const cdnUrl = settings?.public_images_url || 'https://media.link.et';
    return `${cdnUrl.replace(/\/+$/, '')}/${path}${parsed.search}${parsed.hash}`;
  } catch {
    return undefined;
  }
}

export function getAssetUrl(url: string) {
  const publicImageUrl = getPublicImageUrl(url);
  if (publicImageUrl) {
    return publicImageUrl;
  }

  if (isAbsoluteUrl(url) || url.startsWith('//')) {
    return url;
  }

  const settings = getBootstrapData()?.settings;
  const assetUrl = settings?.asset_url || settings?.base_url || '';

  //remove leading slash
  url = url.replace(/^\/+/, '');

  if (url.startsWith('assets/')) {
    return `${assetUrl}/build/${url}`;
  }

  return `${assetUrl}/${url}`;
}
