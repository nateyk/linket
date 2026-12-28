export const PORTAL_SECTIONS = [
  'overview',
  'courses',
  'downloads',
  'audio',
  'orders',
  'following',
  'settings',
] as const;

export type PortalSection = (typeof PORTAL_SECTIONS)[number];

/**
 * Parses the `?section=` query param. Missing or empty means the portal
 * home ('overview'). A present but unknown value returns `null` so the
 * caller can redirect to `/myportal` instead of silently rendering
 * Overview for a destination that does not exist (D10).
 */
export function parsePortalSection(
  raw: string | null | undefined,
): PortalSection | null {
  if (!raw) {
    return 'overview';
  }
  if ((PORTAL_SECTIONS as readonly string[]).includes(raw)) {
    return raw as PortalSection;
  }
  return null;
}
