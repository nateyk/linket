// Match browser/Vite module fetch failures, not arbitrary errors, syntax
// problems, authorization responses, or failed HTTP API requests.
export function isRouteModuleLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return /^(?:Failed to fetch dynamically imported module(?:\s*:\s*.*)?|Importing a module script failed\.?|Error loading dynamically imported module(?:\s*:\s*.*)?|Unable to preload CSS for\s+.*)$/i.test(
    error.message,
  );
}

// Do not automatically reload on arbitrary editor/form routes. These specific
// previously committed screens are read-only entry points; /login -> /dashboard
// is included only after authentication has succeeded (checked by the caller).
const readOnlyEntryPaths = new Set([
  '/login',
  '/dashboard',
  '/notifications',
  '/admin/insights',
  '/admin/insights/events',
  '/admin/insights/visitors',
  '/admin/items',
  '/admin/users',
]);

export function shouldAutomaticallyReloadRoute(
  from: string | undefined,
  to: string,
): boolean {
  if (!from || from === to || !readOnlyEntryPaths.has(from)) return false;
  if (from === '/login') return to === '/dashboard';
  return (
    to === '/dashboard' ||
    to === '/admin/insights' ||
    to === '/admin/insights/events' ||
    to === '/admin/insights/visitors' ||
    to === '/admin/items' ||
    /^\/admin\/items\/\d+$/.test(to) ||
    /^\/admin\/users\/\d+\/details$/.test(to)
  );
}

const recoveryKey = 'linket.route-module-reload';
const recoveryCooldownMs = 60_000;

/**
 * A timer persisted across reloads allows one bounded automatic attempt per
 * tab within the cooldown. No storage access means no automatic reload,
 * leaving the explicit Retry action usable.
 */
export function claimAutomaticRouteReload(now = Date.now()): boolean {
  try {
    const previous = sessionStorage.getItem(recoveryKey);
    if (previous !== null) {
      const elapsed = now - Number(previous);
      if (!Number.isFinite(elapsed) || elapsed < recoveryCooldownMs) return false;
    }
    sessionStorage.setItem(recoveryKey, String(now));
    return true;
  } catch {
    return false;
  }
}

export function reloadCurrentRouteDocument(): void {
  window.location.reload();
}
