import {authRoutes} from '@common/auth/auth-routes';
import {
  isGuestAuthEntryPath,
  loadGuestLoginPage,
  loadGuestRegisterPage,
} from './auth-entry-paths';

export const appAuthPageOverrides = {
  loginRoute: {lazy: loadGuestLoginPage},
  registerRoute: {lazy: loadGuestRegisterPage},
} satisfies Parameters<typeof authRoutes>[0];

export function guestAuthEntryRoutes() {
  return authRoutes(appAuthPageOverrides).filter(
    route => route.path && isGuestAuthEntryPath(route.path),
  );
}
