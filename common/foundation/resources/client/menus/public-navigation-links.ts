// Keep legacy routes and explicit guest recovery links available, but do not
// surface the old portal landing page as a public marketing menu destination.
export function isLegacyPortalRoot(action: string, baseUrl: string): boolean {
  const rootPattern = /^\/(?:myportal|my-portal|my-protal)\/?$/;
  if (rootPattern.test(action)) return true;
  if (!/^https?:\/\//i.test(action)) return false;
  try {
    const url = new URL(action);
    return (
      url.origin === new URL(baseUrl).origin &&
      rootPattern.test(url.pathname) &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}
