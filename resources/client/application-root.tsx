import {RootRoute} from '@common/core/common-provider';
import {useAuth} from '@common/auth/use-auth';
import {useEffect} from 'react';
import {useLocation} from 'react-router';

export function CreatorConversionRoot() {
  const {pathname} = useLocation();
  const {isLoggedIn} = useAuth();
  useEffect(() => {
    const config = document.getElementById('creator-analytics-config');
    if (config) config.dataset.authenticated = String(isLoggedIn);
  }, [isLoggedIn]);
  useEffect(() => {
    if (!/^\/dashboard\/items\/[^/]+\/course\/preview\/?$/.test(pathname)) {
      window.linketCreatorAnalytics?.pageView(pathname);
    }
  }, [pathname]);
  return <RootRoute />;
}
