import {SiteConfig} from '@app/site-config';
import {ColorSchemeProvider} from '@common/core/color-scheme-provider';
import {BaseSiteConfig} from '@common/core/settings/base-site-config';
import {SiteConfigContext} from '@common/core/settings/site-config-context';
import {queryClient} from '@common/http/query-client';
import {Tooltip} from '@shadcn/tooltip/tooltip';
import {QueryClientProvider} from '@tanstack/react-query';
import deepMerge from 'deepmerge';
import {domAnimation, LazyMotion} from 'framer-motion';
import {NuqsAdapter} from 'nuqs/adapters/react-router/v7';
import {lazy, Suspense, useEffect, useState, type ReactNode} from 'react';
import {Outlet} from 'react-router';
import {ErrorBoundary} from 'react-error-boundary';

const siteConfig = deepMerge(BaseSiteConfig, SiteConfig);
const RouteExtras = lazy(() => import('@app/public-marketing-extras'));

export function PublicMarketingProviders({children}: {children: ReactNode}) {
  return (
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={domAnimation}>
        <SiteConfigContext.Provider value={siteConfig}>
          <ColorSchemeProvider>
            <Tooltip.Provider><NuqsAdapter>{children}</NuqsAdapter></Tooltip.Provider>
          </ColorSchemeProvider>
        </SiteConfigContext.Provider>
      </LazyMotion>
    </QueryClientProvider>
  );
}

export function PublicMarketingRoot() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Let the public page paint before loading dialogs, notifications and notices.
    let first = 0;
    let second = 0;
    const afterMount = () => {
      first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => setReady(true));
      });
    };
    // A guest homepage can commit off-document while its native first paint
    // owns an active pointer/menu. Don't mount body portals or scroll
    // restoration until the actual application is connected.
    if (document.querySelector('[data-home-preview]') && !document.getElementById('root')) {
      document.addEventListener('home-preview-mounted', afterMount, {once: true});
    } else {
      afterMount();
    }
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      document.removeEventListener('home-preview-mounted', afterMount);
    };
  }, []);
  return <><Outlet />{ready && (
    <ErrorBoundary fallback={null}>
      <Suspense fallback={null}><RouteExtras /></Suspense>
    </ErrorBoundary>
  )}</>;
}
