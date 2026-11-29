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

  return defaultLogos.has(path.replace(/^\/+/, ''))
    ? `${path}?v=linket-brand-2026`
    : path;
}
