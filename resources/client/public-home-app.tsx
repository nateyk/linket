import {prepareHomePreviewRoot, useHomePreviewHandoff} from '@app/landing/home-preview-handoff';
import {Component} from '@app/landing/landing-page';
import {createPublicMarketingApp} from '@app/public-marketing-router';

function PublicHomeRoute() {
  useHomePreviewHandoff();
  return <Component />;
}

export const PublicHomeApp = createPublicMarketingApp([{path: '/', Component: PublicHomeRoute}]);

// The guest entry is selected only for a resolved public landing route.
prepareHomePreviewRoot();
