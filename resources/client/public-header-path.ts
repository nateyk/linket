export function getPublicHeaderPath(
  pathname: string,
  basename: string,
): string {
  const basePath = basename.replace(/\/+$/, '');

  if (!basePath) {
    return pathname || '/';
  }

  if (pathname === basePath) {
    return '/';
  }

  if (!pathname.startsWith(`${basePath}/`)) {
    return pathname || '/';
  }

  // The prefix check above guarantees the remaining path begins with '/'.
  return pathname.slice(basePath.length);
}
