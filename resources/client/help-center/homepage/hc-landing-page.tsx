import {ColorfulHeader} from '@app/help-center/homepage/colorful-header';
import {HcLandingContent} from '@app/help-center/homepage/hc-landing-content';
import {SimpleHeader} from '@app/help-center/homepage/simple-header';
import {helpCenterQueries} from '@app/help-center/help-center-queries';
import {PageMetaTags} from '@common/http/page-meta-tags';
import {useQuery} from '@tanstack/react-query';
import {Suspense} from 'react';
import {Footer} from '@common/ui/footer/footer';
import {useSettings} from '@ui/settings/use-settings';
import {Trans} from '@ui/i18n/trans';

export function Component() {
  const {hcLanding} = useSettings();
  const query = useQuery(helpCenterQueries.categories.landingPageData());
  const headerVariant = hcLanding?.header?.variant ?? 'colorful';

  return (
    <div className="isolate min-h-screen bg-background">
      {query.data && <PageMetaTags query={query} />}
      {headerVariant === 'simple' ? <SimpleHeader /> : <ColorfulHeader />}
      <div className="container relative z-10 mx-auto mb-60 max-w-7xl bg-background px-6 pb-24 pt-10 md:px-10 md:pt-14">
        <main>
          <Suspense fallback={null}><HcLandingContent /></Suspense>
          <nav aria-label="Creator setup guides" className="mt-8 space-y-3 border-t border-border pt-6">
            <h2 className="text-xl font-semibold"><Trans message="Explore creator setup guides" /></h2>
            <div className="flex flex-wrap gap-4 text-primary underline underline-offset-4">
              <a href="/features/storefront-builder"><Trans message="Set up a storefront" /></a>
              <a href="/features/downloads"><Trans message="Sell a digital download" /></a>
              <a href="/features/courses"><Trans message="Create an online course" /></a>
            </div>
          </nav>
        </main>
      </div>
      {hcLanding?.show_footer ? <Footer className="px-40" /> : null}
    </div>
  );
}
