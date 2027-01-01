import {dashboardSalesOptions, defaultDashboardDateRange} from '@app/dashboard/dashboard-sales-queries';
import {
  dashboardStoresListOptions,
  retrieveBiolinkOptions,
  retrieveStoreOptions,
} from '@app/dashboard/stores/stores-queries';
import {retrieveDomainOptions} from '@app/dashboard/custom-domains/domains-queries';
import {
  listFoldersOptions,
  retrieveFolderOptions,
} from '@app/dashboard/folders/folders-queries';
import {
  listLinkOverlaysOptions,
  retrieveLinkOverlayOptions,
} from '@app/dashboard/link-overlays/link-overlays-queries';
import {
  listLinkPagesOptions,
  retrieveLinkPageOptions,
} from '@app/dashboard/link-pages/link-pages-queries';
import {
  listLinksOptions,
  retrieveLinkOptions,
} from '@app/dashboard/links/links-queries';
import {
  listQrCodesOptions,
  retrieveQrCodeOptions,
} from '@app/dashboard/qr-codes/qr-codes-queries';
import {listTrackingPixelsOptions} from '@app/dashboard/tracking-pixels/tracking-pixels-queries';
import {DatatableRouteType} from '@app/dashboard/use-datatable-route-type';
import {usageOptions} from '@app/dashboard/use-usage';
import {auth} from '@common/auth/use-auth';
import {queryClient} from '@common/http/query-client';
import {listWorkspacesOptions} from '@common/workspace/workspace-queries';
import {useWorkspaceStore} from '@common/workspace/workspace-store';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {searchParamsFromUrl, searchParamsToObject} from '@ui/utils/urls/search-params-from-url';
import {creatorSupportRoutes} from '@app/dashboard/creator-support-routes';
import {redirect, RouteObject} from 'react-router';

export const sharedDashboardRoutes = (routeType: DatatableRouteType) => {
  const isDashboard = routeType === 'dashboard';
  const routes: RouteObject[] = [];

  // links — admin only (internalized for creator dashboard)
  if (!isDashboard) {
    routes.push(
      {
        path: 'links',
        lazy: () =>
          import('@app/dashboard/links/links-datatable-page/links-datatable-page'),
        loader: ({request}) =>
          queryClient.ensureQueryData(
            listLinksOptions(routeType, searchParamsFromUrl(request.url)),
          ),
      },
      {
        path: 'links/:linkId',
        lazy: () =>
          import('@app/dashboard/links/link-details-page/link-details-page'),
        loader: ({params}) =>
          queryClient.ensureQueryData(
            retrieveLinkOptions(Number(params.linkId!)),
          ),
        children: [
          {
            index: true,
            lazy: () =>
              import('@app/dashboard/links/link-details-page/link-settings-page'),
          },
          {
            path: 'insights',
            lazy: () =>
              import('@app/dashboard/links/link-details-page/link-insights-page'),
          },
        ],
      },
    );
  }

  // qr codes — admin only (disabled from creator dashboard)
  if (!isDashboard) {
    routes.push(
      {
        path: 'qr-codes',
        lazy: () =>
          import('@app/dashboard/qr-codes/qr-codes-datatable-page/qr-codes-datatable-page'),
        loader: ({request}) =>
          queryClient.ensureQueryData(
            listQrCodesOptions(routeType, searchParamsFromUrl(request.url)),
          ),
      },
      {
        path: 'qr-codes/:qrCodeId',
        lazy: () =>
          import('@app/dashboard/qr-codes/qr-code-details-page/qr-code-details-page'),
        loader: ({params}) =>
          queryClient.ensureQueryData(
            retrieveQrCodeOptions(Number(params.qrCodeId!)),
          ),
        children: [
          {
            index: true,
            lazy: () =>
              import('@app/dashboard/qr-codes/qr-code-details-page/qr-code-settings-page'),
          },
          {
            path: 'insights',
            lazy: () =>
              import('@app/dashboard/qr-codes/qr-code-details-page/qr-code-insights-page'),
          },
        ],
      },
    );
  }

  // stores — canonical storefront editor (replaces biolinks)
  routes.push({
    path: 'stores/:storeId',
    lazy: () => import('@app/dashboard/stores/store-editor/store-editor-page'),
    loader: ({params}) =>
      queryClient.ensureQueryData(
        retrieveStoreOptions(String(params.storeId!)),
      ),
    children: [
      {
        index: true,
        lazy: async () => {
          const {BiolinkContentTab} =
            await import('@app/dashboard/stores/store-editor/store-editor-page');
          return {Component: BiolinkContentTab};
        },
      },
      {
        path: 'about',
        lazy: async () => {
          const {BiolinkAboutTab} =
            await import('@app/dashboard/stores/store-editor/store-editor-page');
          return {Component: BiolinkAboutTab};
        },
      },
      {
        path: 'seo',
        lazy: async () => {
          const {StoreSeoPage} =
            await import('@app/dashboard/stores/store-editor/store-editor-page');
          return {Component: StoreSeoPage};
        },
      },
      {
        path: 'appearance',
        lazy: () =>
          import('@app/dashboard/stores/store-editor/appearance/biolink-appearance-tab'),
      },
      {
        path: 'insights',
        lazy: () => import('@app/dashboard/stores/store-insights-page'),
      },
    ],
  });

  // biolinks — legacy alias, 308 redirect to stores
  routes.push({
    path: 'biolinks/:biolinkId',
    loader: ({params}) =>
      redirect(`/${routeType}/stores/${params.biolinkId}`, 308),
  });

  // folders — admin only (disabled from creator dashboard)
  if (!isDashboard) {
    routes.push(
      {
        path: 'folders',
        lazy: () =>
          import('@app/dashboard/folders/folders-datatable-page/folders-datatable-page'),
        loader: ({request}) =>
          queryClient.ensureQueryData(
            listFoldersOptions(routeType, searchParamsFromUrl(request.url)),
          ),
      },
      {
        path: 'folders/:folderId',
        lazy: () =>
          import('@app/dashboard/folders/folder-details-page/folder-details-page'),
        loader: ({params}) =>
          queryClient.ensureQueryData(
            retrieveFolderOptions(Number(params.folderId!)),
          ),
        children: [
          {
            index: true,
            lazy: () =>
              import('@app/dashboard/folders/folder-details-page/folder-settings-page'),
          },
          {
            path: 'insights',
            lazy: () =>
              import('@app/dashboard/folders/folder-details-page/folder-insights-page'),
          },
          {
            path: 'links',
            lazy: () =>
              import('@app/dashboard/folders/folder-links-datatable-page/folder-links-datatable-page'),
            loader: ({request, params}) =>
              queryClient.ensureQueryData(
                listLinksOptions(routeType, {
                  ...searchParamsFromUrl(request.url),
                  folder_id: Number(params.folderId!),
                }),
              ),
          },
        ],
      },
      {
        path: 'folders/:folderId/links/:linkId',
        lazy: () =>
          import('@app/dashboard/links/link-details-page/link-details-page'),
        loader: ({params}) =>
          Promise.allSettled([
            queryClient.ensureQueryData(
              retrieveFolderOptions(Number(params.folderId!)),
            ),
            queryClient.ensureQueryData(
              retrieveLinkOptions(Number(params.linkId!)),
            ),
          ]),
        children: [
          {
            index: true,
            lazy: () =>
              import('@app/dashboard/links/link-details-page/link-settings-page'),
          },
          {
            path: 'insights',
            lazy: () =>
              import('@app/dashboard/links/link-details-page/link-insights-page'),
          },
        ],
      },
      {
        path: 'folders/:folderId/links/:linkId/edit',
        lazy: () =>
          import('@app/dashboard/links/link-details-page/link-settings-page'),
        loader: ({params}) =>
          Promise.allSettled([
            queryClient.ensureQueryData(
              retrieveFolderOptions(Number(params.folderId!)),
            ),
            queryClient.ensureQueryData(
              retrieveLinkOptions(Number(params.linkId!)),
            ),
          ]),
      },
    );
  }

  // custom domains — admin only (disabled from creator dashboard)
  if (!isDashboard) {
    routes.push(
      {
        path: 'custom-domains',
        lazy: () =>
          import('@app/dashboard/custom-domains/domains-datatable-page'),
      },
      {
        path: 'custom-domains/:domainId',
        lazy: () =>
          import('@app/dashboard/custom-domains/domain-insights-page'),
        loader: ({params}) =>
          queryClient.ensureQueryData(
            retrieveDomainOptions(Number(params.domainId!)),
          ),
      },
    );
  }

  // tracking pixels — kept for both (PRO growth tool)
  routes.push({
    path: 'pixels',
    shouldRevalidate: () => false,
    lazy: () =>
      import('@app/dashboard/tracking-pixels/tracking-pixels-datatable-page'),
    loader: ({request}) =>
      queryClient.ensureQueryData(
        listTrackingPixelsOptions(routeType, searchParamsFromUrl(request.url)),
      ),
  });

  // CTA overlays — admin only (disabled from creator dashboard)
  if (!isDashboard) {
    routes.push(
      {
        path: 'link-overlays',
        shouldRevalidate: () => false,
        lazy: () =>
          import('@app/dashboard/link-overlays/link-overlays-datatable-page/link-overlays-datatable-page'),
        loader: ({request}) =>
          queryClient.ensureQueryData(
            listLinkOverlaysOptions(
              routeType,
              searchParamsFromUrl(request.url),
            ),
          ),
      },
      {
        path: 'link-overlays/new',
        lazy: () =>
          import('@app/dashboard/link-overlays/crupdate/create-link-overlay-page'),
      },
      {
        path: 'link-overlays/:overlayId',
        lazy: () =>
          import('@app/dashboard/link-overlays/crupdate/update-link-overlay-page'),
        loader: ({params}) =>
          queryClient.ensureQueryData(
            retrieveLinkOverlayOptions(Number(params.overlayId!)),
          ),
      },
    );
  }

  // link pages — admin only (disabled from creator dashboard)
  if (!isDashboard) {
    routes.push(
      {
        path: 'link-pages',
        lazy: () =>
          import('@app/dashboard/link-pages/link-pages-datatable-page/link-pages-datatable-page'),
        loader: ({request}) =>
          queryClient.ensureQueryData(
            listLinkPagesOptions(routeType, searchParamsFromUrl(request.url)),
          ),
      },
      {
        path: 'link-pages/new',
        lazy: () => import('@app/dashboard/link-pages/create-link-page'),
      },
      {
        path: 'link-pages/:pageId',
        lazy: () => import('@app/dashboard/link-pages/edit-link-page'),
        loader: ({params}) =>
          queryClient.ensureQueryData(
            retrieveLinkPageOptions(Number(params.pageId!)),
          ),
      },
    );
  }

  // keep biolink query compat for old imports that still use retrieveBiolinkOptions
  // (stores and biolinks share same table until Phase 3 flag)
  void retrieveBiolinkOptions;

  return routes;
};

/**
 * Maps a stored dashboard-homepage setting value to its current key.
 * 'digital-products' is the pre-rename value; both resolve to 'items'.
 */
export function normalizeHomepageValue(value: string | undefined): string {
  if (value === 'digital-products') return 'items';
  if (value === 'sales-payouts') return 'orders';
  return value ?? '';
}

const creatorPreviewMiddleware: NonNullable<RouteObject['middleware']> = [
  () => {
    if (!auth.isLoggedIn) throw redirect('/login');
  },
  async () => {
    if (!useWorkspaceStore.getState().workspaces.length) {
      const response = await queryClient.ensureQueryData(listWorkspacesOptions());
      useWorkspaceStore.getState().init(response.data);
    }
  },
];

export const dashboardRoutes: RouteObject[] = [
  {
    path: 'dashboard',
    middleware: creatorPreviewMiddleware,
    lazy: () => import('@app/dashboard/layout/app-dasbboard-layout'),
    handle: {linketRoutesType: 'dashboard'},
    loader: () => {
      // no need to wait for the query to complete
      void queryClient.ensureQueryData(usageOptions()).catch(() => {
        // The usage widget owns its error state; a background request must
        // not become an unhandled rejection during dashboard startup.
      });
    },
    children: [
      {
        index: true,
        loader: () => {
          const homepage = normalizeHomepageValue(
            getBootstrapData().settings.dashboard?.homepage,
          );
          const homepageRoutes: Record<string, string> = {
            biolinks: '/dashboard/stores',
            stores: '/dashboard/stores',
            items: '/dashboard/items',
            // legacy stored value, normalized above; kept for clarity
            'digital-products': '/dashboard/items',
            'sales-payouts': '/dashboard/orders',
            orders: '/dashboard/orders',
            insights: '/dashboard/insights',
          };
          const destination = homepage ? homepageRoutes[homepage] : undefined;

          if (destination) return redirect(destination);

          // Workspace middleware runs before loaders. Warm the same query
          // the Overview widgets observe; never delay the shell on API data.
          const workspaceId = useWorkspaceStore.getState().activeWorkspace?.id;
          if (auth.isLoggedIn && workspaceId != null) {
            void queryClient.prefetchQuery(
              dashboardSalesOptions(workspaceId, defaultDashboardDateRange()),
            );
          }
          return null;
        },
        lazy: () => import('@app/dashboard/dashboard-home-page'),
      },
      {
        path: 'insights',
        lazy: () => import('@app/dashboard/reports/insights-page'),
        children: [
          {
            index: true,
            lazy: () =>
              import('@app/dashboard/reports/workspace-insights-page'),
          },
          {
            path: 'events',
            lazy: () =>
              import('@app/dashboard/reports/workspace-tracked-events-table-page'),
          },
        ],
      },
      {
        path: 'messages',
        lazy: () => import('@app/messaging/creator-messaging-page'),
      },
      {
        path: 'messages/:conversationId',
        lazy: () => import('@app/messaging/creator-messaging-page'),
      },
      {
        path: 'items',
        lazy: () =>
          import('@app/dashboard/digital-products/digital-products-page'),
      },
      {
        path: 'services',
        lazy: () => import('@app/dashboard/services/services-page'),
      },
      {
        path: 'services/new',
        lazy: () => import('@app/dashboard/services/service-form-page'),
      },
      {
        path: 'services/:serviceId/edit',
        lazy: () => import('@app/dashboard/services/service-form-page'),
      },
      {
        path: 'services/inquiries',
        lazy: () =>
          import('@app/dashboard/services/services-inquiries-page'),
      },
      {
        path: 'items/new',
        lazy: () =>
          import('@app/dashboard/digital-products/product-type-selection-page'),
      },
      {
        path: 'items/new/details',
        loader: ({request}) => {
          const url = new URL(request.url);
          const type = url.searchParams.get('type');
          if (!['digital', 'ebook', 'audio', 'course'].includes(type ?? '')) {
            return redirect('/dashboard/items/new');
          }
          const forward = new URLSearchParams();
          for (const key of ['price_cents', 'billing'] as const) {
            const value = url.searchParams.get(key);
            if (value !== null && value !== '') forward.set(key, value);
          }
          const suffix = [...forward].length ? `?${forward}` : '';
          return redirect(`/dashboard/items/new/${type}${suffix}`);
        },
        lazy: () =>
          import('@app/dashboard/digital-products/product-type-selection-page'),
      },
      {
        path: 'items/new/course',
        lazy: () => import('@app/dashboard/courses/create-course-page'),
      },
      {
        path: 'items/new/telegram_access',
        lazy: () => import('@app/dashboard/telegram-access/telegram-offer-page'),
      },
      {
        path: 'items/:productId/telegram',
        lazy: () => import('@app/dashboard/telegram-access/telegram-offer-page'),
      },
      {
        path: 'items/new/:creationType',
        loader: ({params}) =>
          ['digital', 'ebook', 'audio'].includes(params.creationType ?? '')
            ? null
            : redirect('/dashboard/items/new'),
        lazy: () =>
          import('@app/dashboard/digital-products/digital-product-form-page'),
      },
      {
        path: 'items/:productId/edit',
        lazy: () =>
          import('@app/dashboard/digital-products/digital-product-form-page'),
      },
      {
        path: 'items/:productId/course',
        lazy: () => import('@app/dashboard/courses/course-builder-page'),
      },
      {
        path: 'items/:productId/course/analytics',
        lazy: async () => {
          const m = await import('@app/dashboard/courses/course-analytics-page');
          return {Component: m.CourseAnalyticsPage};
        },
      },
      {
        path: 'items/:productId/statistics',
        lazy: () =>
          import('@app/dashboard/digital-products/product-statistics-page'),
      },
      {
        path: 'items/:productId/reviews',
        lazy: () =>
          import('@app/dashboard/digital-products/product-reviews-page'),
      },
      {
        path: 'orders',
        loader: ({request}) => {
          const url = new URL(request.url);
          if (url.searchParams.get('tab') === 'billing') {
            throw redirect('/account-settings/billing');
          }
          return null;
        },
        lazy: () =>
          import('@app/dashboard/digital-products/direct-billing-page'),
      },
      {
        path: 'withdrawals',
        lazy: () =>
          import('@app/dashboard/digital-products/creator-withdrawals-page'),
      },
      {
        path: 'sales-payments',
        loader: ({request}) =>
          redirect(`/dashboard/orders${new URL(request.url).search}`, 308),
      },
      {
        path: 'sales-payouts',
        loader: ({request}) =>
          redirect(`/dashboard/orders${new URL(request.url).search}`, 308),
      },
      {
        path: 'legacy-payouts',
        loader: () => redirect('/dashboard/withdrawals', 308),
      },
      {
        path: 'commerce',
        loader: () => redirect('/dashboard'),
      },

      // stores — canonical
      {
        path: 'stores',
        lazy: () => import('@app/dashboard/stores/stores-page'),
        loader: ({request}) => {
          // Fetch alongside the lazy route, without making a transient API
          // failure replace the whole dashboard with the root error screen.
          void queryClient.prefetchQuery(
            dashboardStoresListOptions(searchParamsToObject(new URL(request.url).searchParams)),
          );
          return null;
        },
      },
      // biolinks — legacy 308 alias
      {
        path: 'biolinks',
        loader: () => redirect('/dashboard/stores', 308),
      },

      ...creatorSupportRoutes,
      ...sharedDashboardRoutes('dashboard'),
    ],
  },
  {
    path: 'dashboard/items/:productId/course/preview',
    middleware: creatorPreviewMiddleware,
    lazy: () => import('@app/dashboard/courses/course-preview-page'),
  },
];
