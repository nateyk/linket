import {getPublicImageUrl} from '@ui/utils/urls/get-asset-url';

const defaultLogos = new Set([
  'images/logo-dark.svg',
  'images/logo-light.svg',
  'images/logo-dark.png',
  'images/logo-light.png',
  'images/mobile-logo-dark.svg',
  'images/mobile-logo-light.svg',
]);

/** Refresh the bundled brand assets without changing administrator-uploaded URLs. */
export function brandingLogoUrl(path?: string | null): string | undefined {
  if (!path) return undefined;

  if (!defaultLogos.has(path.replace(/^\/+/, ''))) return path;

  const versionedPath = `${path}?v=linket-blue-600`;
  return getPublicImageUrl(versionedPath) ?? versionedPath;
}
