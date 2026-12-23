import {Component as HelpShell} from '@app/help-center/homepage/hc-public-shell';
import {Component as HelpLanding} from '@app/help-center/homepage/hc-landing-page';
import {helpCenterQueries} from '@app/help-center/help-center-queries';
import {createPublicMarketingApp} from '@app/public-marketing-router';
import {queryClient} from '@common/http/query-client';

export const PublicHelpApp = createPublicMarketingApp([{
  path: window.location.pathname,
  Component: HelpShell,
  children: [{
    index: true,
    Component: HelpLanding,
    loader: () => { void queryClient.prefetchQuery(helpCenterQueries.categories.landingPageData()); return null; },
  }],
}]);
