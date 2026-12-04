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

  return pathname.slice(basePath.length) || '/';
}
