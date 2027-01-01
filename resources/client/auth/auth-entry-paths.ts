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

/** Keep page imports separate from the router's static dependency graph. */
export function loadGuestLoginPage() {
  return import('@app/auth/app-login-page');
}

export function loadGuestRegisterPage() {
  return import('@app/auth/app-register-page');
}

/** Start only the selected sign-in/up page alongside the guest shell.
 * The caller still leaves navigation, guards and failures to the router.
 * Other auth routes keep their existing loading behavior. */
export async function preloadGuestAuthPage(path: string): Promise<void> {
  const normalized = path.replace(/\/+$/, '');
  if (normalized === '/login' || normalized === '/workspace/join/login') {
    await loadGuestLoginPage();
  } else if (normalized === '/register' || normalized === '/workspace/join/register') {
    await loadGuestRegisterPage();
  }
}
