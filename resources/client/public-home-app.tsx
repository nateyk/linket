import {prepareHomePreviewRoot, useHomePreviewHandoff, useHomePreviewReady} from '@app/landing/home-preview-handoff';
import {Component} from '@app/landing/landing-page';
import {createPublicMarketingApp} from '@app/public-marketing-router';

function PublicHomeRoute() {
  useHomePreviewHandoff();
  return <Component />;
}

const MarketingApp = createPublicMarketingApp([{path: '/', Component: PublicHomeRoute}]);

export function PublicHomeApp() {
  const ready = useHomePreviewReady();
  return ready ? <MarketingApp /> : null;
}

// The guest entry is selected only for a resolved public landing route.
prepareHomePreviewRoot();
