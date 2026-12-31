import {redirect, type RouteObject} from 'react-router';

// Preserve the root-level legacy redirects before workspace/layout
// middleware. Both the full router and the lightweight entry share these.
export const creatorDashboardAliases: RouteObject[] = [
  {
    path: 'dashboard/biolinks',
    loader: () => redirect('/dashboard/stores', 308),
  },
  {
    path: 'dashboard/biolinks/:biolinkId',
    loader: ({params}) => redirect(`/dashboard/stores/${params.biolinkId}`, 308),
  },
];
