import {authRoutes} from '@common/auth/auth-routes';
import {isGuestAuthEntryPath} from './auth-entry-paths';

export const appAuthPageOverrides = {
  loginRoute: {lazy: () => import('@app/auth/app-login-page')},
  registerRoute: {lazy: () => import('@app/auth/app-register-page')},
} satisfies Parameters<typeof authRoutes>[0];

export function guestAuthEntryRoutes() {
  return authRoutes(appAuthPageOverrides).filter(
    route => route.path && isGuestAuthEntryPath(route.path),
  );
}
