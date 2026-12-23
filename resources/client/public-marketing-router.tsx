import {PublicMarketingProviders, PublicMarketingRoot} from '@app/public-marketing-provider';
import {PageErrorMessage} from '@common/http/errors/page-error-message';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {createBrowserRouter, redirectDocument, RouterProvider, type RouteObject} from 'react-router';

export function createPublicMarketingApp(routes: RouteObject[]) {
  const router = createBrowserRouter([{
    element: <PublicMarketingRoot />,
    errorElement: <PageErrorMessage />,
    children: [...routes, {path: '*', loader: ({request}) => redirectDocument(request.url)}],
  }], {basename: getBootstrapData().settings.html_base_uri});

  return function PublicMarketingApp() {
    return <PublicMarketingProviders><RouterProvider router={router} useTransitions /></PublicMarketingProviders>;
  };
}
