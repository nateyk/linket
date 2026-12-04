import {Header} from '@common/ui/landing-page/header/header';
import {CommonProviders} from '@common/core/common-provider';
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
    <CommonProviders>
      <RouterProvider router={headerRouter} />
    </CommonProviders>
  );
}

const mount = document.getElementById('public-header-root');

if (mount) {
  createRoot(mount).render(<PublicHeaderApp />);
}
