import {Header} from '@common/ui/landing-page/header/header';
import {PublicGuideProviders} from './public-guide-providers';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {
  createBrowserRouter,
  redirectDocument,
  RouterProvider,
} from 'react-router';
import {createRoot} from 'react-dom/client';
import {getPublicHeaderPath} from './public-header-path';
import './app.css';

const basename = getBootstrapData().settings.html_base_uri;
const headerRouter = createBrowserRouter([
  {
    path: getPublicHeaderPath(window.location.pathname, basename),
    element: <Header />,
  },
  {
    path: '*',
    loader: ({request}) => redirectDocument(request.url),
  },
], {basename});

function PublicHeaderApp() {
  return (
    <PublicGuideProviders>
      <RouterProvider router={headerRouter} />
    </PublicGuideProviders>
  );
}

const mount = document.getElementById('public-header-root');

if (mount) {
  const root = createRoot(mount);
  if (getBootstrapData().user) {
    // Signed-in navigation retains the full application providers.
    void import('@common/core/common-provider').then(({CommonProviders}) => {
      root.render(<CommonProviders><RouterProvider router={headerRouter} /></CommonProviders>);
    });
  } else {
    root.render(<PublicHeaderApp />);
  }
}
