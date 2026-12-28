import {useAuth} from '@common/auth/use-auth';
import {isAccountPurchasesPath} from './account-purchases-paths';
import {useLocation} from 'react-router';
import {MyPortalLibrary} from './my-portal-library';
import {RecoveryRequest} from './portal-recovery';

export function Component() {
  const location = useLocation();
  const {user, isLoggedIn: isAuth} = useAuth();
  const account = isAccountPurchasesPath(location.pathname);
  const recovery = new URLSearchParams(location.search).get('recovery') === '1';
  if (account && isAuth) return <MyPortalLibrary key={user?.id} mode="auth" account />;
  const forceRecovery =
    (location.state as {forceRecovery?: boolean} | null)?.forceRecovery === true;

  if (recovery && !forceRecovery) return <MyPortalLibrary key="guest-recovery" mode="guest" />;

  if (isAuth && !forceRecovery) {
    return <MyPortalLibrary mode="auth" />;
  }
  if (
    !forceRecovery &&
    (location.pathname.endsWith('/purchases') ||
      location.pathname === '/myportal' ||
      location.pathname === '/myportal/')
  ) {
    return <MyPortalLibrary mode="guest" />;
  }
  return <RecoveryRequest />;
}
