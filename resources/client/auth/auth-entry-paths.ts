// Exact guest entry paths only. Other destinations, including authenticated
// verification, OAuth returns and reset links, retain their full route graph.
const authEntryPaths = new Set([
  '/login',
  '/register',
  '/workspace/join/login',
  '/workspace/join/register',
  '/forgot-password',
]);

export function isGuestAuthEntryPath(path: string): boolean {
  return authEntryPaths.has(path.replace(/\/+$/, '') || '/');
}
