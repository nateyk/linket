import {accountPurchasesPath, clearPurchaseReturn, legacyPurchaseDestination, purchaseLoginLocation, rememberPurchaseReturn} from '@app/digital-products/public/account-purchases-paths';
import {
  listWebhookAttemptsOptions,
  retrieveWebhookAttemptOptions,
  retrieveWebhookOptions,
} from '@app/account-settings/webhooks/webhook-queries';
import {adminRoutes} from '@app/admin/admin-routes';
import {agentRoutes} from '@app/dashboard/agent-routes';
import {dashboardRoutes} from '@app/dashboard/dashboard-routes';
import {helpCenterRoutes} from '@app/help-center/help-center-routes';
import {
  customerNewTicketLoader,
  customerTicketShowLoader,
  customerTicketsIndexLoader,
} from '@app/help-center/homepage/hc-public-routes';
import {retrieveLinkPageOptions} from '@app/dashboard/link-pages/link-pages-queries';
import {landingPageDataQueryOptions} from '@app/landing/use-landing-page-data';
import {getSettingsPreviewMode} from '@common/admin/settings/preview/use-settings-preview-mode';
import {listProductsOptions} from '@common/admin/subscriptions/products-queries';
import {authRoutes} from '@common/auth/auth-routes';
import {getAccountSettingsOptions} from '@common/auth/ui/account-settings/account-settings-queries';
import {auth, useAuth} from '@common/auth/use-auth';
import {billingPageChildRoutes} from '@common/billing/billing-page/billing-page-routes';
import {checkoutRoutes} from '@common/billing/checkout/checkout-routes';
import {
  RootErrorElement,
  RootRoute,
  rootRouteMiddleware,
} from '@common/core/common-provider';
import {commonRoutes} from '@common/core/common-routes';
import {queryClient} from '@common/http/query-client';
import {notificationRoutes} from '@common/notifications/notification-routes';
import {
  listWorkspaceRolesOptions,
  listWorkspacesOptions,
  retrieveWorkspaceOptions,
} from '@common/workspace/workspace-queries';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {StorefrontHydrationFallback} from '@app/short-links/renderers/biolink-renderer/storefront-loading';
import {useEffect} from 'react';
import {createBrowserRouter, redirect, useLocation, type LoaderFunctionArgs} from 'react-router';
import {Fragment} from 'react/jsx-runtime';

// Legacy dashboard aliases — canonical is `/dashboard/stores`, legacy `/dashboard/biolinks` 308.
// Primary redirects live in `dashboard-routes.tsx` (children of `dashboard`).
// Root-level fallbacks below ensure hard-refresh to legacy URL still 308s before
// dashboard layout loader runs.
const legacyDashboardRedirects = [
  {
    path: 'dashboard/biolinks',
    loader: () => redirect('/dashboard/stores', 308),
  },
  {
    path: 'dashboard/biolinks/:biolinkId',
    loader: ({params}: {params: Record<string, string>}) =>
      redirect(`/dashboard/stores/${params.biolinkId}`, 308),
  },
  {
    path: 'admin/biolinks',
    loader: () => redirect('/admin/stores', 308),
  },
  {
    path: 'admin/biolinks/:biolinkId',
    loader: ({params}: {params: Record<string, string>}) =>
      redirect(`/admin/stores/${params.biolinkId}`, 308),
  },
] as const;

// Legacy portal slug — canonical is `/myportal`, legacy `/my-portal` 308.
// The server redirect in routes/web.php covers fresh loads and bookmarks;
// this keeps in-SPA navigation to the old slug working too, preserving
// the subpath and query string (e.g. `/my-portal?section=orders`).
const legacyPortalRedirects = [
  {
    path: 'my-portal/*',
    loader: ({params, request}: {params: Record<string, string>; request: Request}) => {
      const url = new URL(request.url);
      const suffix = params['*'] ?? '';
      return redirect(`/myportal${suffix ? `/${suffix}` : ''}${url.search}`, 308);
    },
  },
] as const;

function legacyPurchaseLoader({request}: LoaderFunctionArgs) {
  const destination = legacyPurchaseDestination(new URL(request.url));
  return destination ? redirect(destination) : null;
}

function accountPurchaseLoader({request}: LoaderFunctionArgs) {
  const url = new URL(request.url);
  if (!auth.isLoggedIn) {
    const target = url.pathname + url.search + url.hash;
    rememberPurchaseReturn(target);
    return redirect(purchaseLoginLocation(target));
  }
  const section = url.searchParams.get('section');
  if (section === 'following') return redirect('/myportal?section=following');
  if (section === 'settings') return redirect('/account-settings/general');
  if (auth.user?.email_verified_at) clearPurchaseReturn();
  return null;
}

function CreatorConversionRoot() {
  const {pathname} = useLocation();
  const {isLoggedIn} = useAuth();
  useEffect(() => {
    const config = document.getElementById('creator-analytics-config');
    if (config) config.dataset.authenticated = String(isLoggedIn);
  }, [isLoggedIn]);
  useEffect(() => {
    if (!/^\/dashboard\/items\/[^/]+\/course\/preview\/?$/.test(pathname)) {
      window.linketCreatorAnalytics?.pageView(pathname);
    }
  }, [pathname]);
  return <RootRoute />;
}

export const appRouter = createBrowserRouter(
  [
    {
      id: 'root',
      element: <CreatorConversionRoot />,
      errorElement: <RootErrorElement />,
      middleware: rootRouteMiddleware,
      hydrateFallbackElement: <StorefrontHydrationFallback />,
      children: [
        {
          path: '/',
          loader: async () => {
            const isLoggedIn = auth.isLoggedIn;
            const loaders = getBootstrapData().loaders;
            const linkeableData = loaders?.linkeablePage;
            const publicDigitalProductPage =
              loaders?.digitalProductPage ||
              loaders?.digitalProductOrderSuccessPage;
            const publicServicePage = loaders?.servicePage;

            if (
              !linkeableData &&
              !publicDigitalProductPage &&
              !publicServicePage
            ) {
              if (
                !isLoggedIn &&
                getBootstrapData().settings.homepage?.type === 'loginPage' &&
                !getSettingsPreviewMode().isInsideSettingsPreview
              ) {
                return redirect('/login');
              }

              if (
                isLoggedIn &&
                !getSettingsPreviewMode().isInsideSettingsPreview
              ) {
                return redirect(getBootstrapData().auth_redirect_uri);
              }
            }

            if (linkeableData || publicDigitalProductPage || publicServicePage) {
              return null;
            }

            return await queryClient.ensureQueryData(
              landingPageDataQueryOptions,
            );
          },
          lazy: () => {
            const loaders = getBootstrapData().loaders;
            if (
              loaders?.linkeablePage ||
              loaders?.digitalProductPage ||
              loaders?.digitalProductOrderSuccessPage ||
              loaders?.servicePage
            ) {
              return import('@app/short-links/linkeable-renderer');
            }
            return import('@app/landing/landing-page');
          },
        },
        ...authRoutes({
          loginRoute: {
            lazy: () => import('@app/auth/app-login-page'),
          },
          registerRoute: {
            lazy: () => import('@app/auth/app-register-page'),
          },
          accountSettingsRoute: {
            lazy: () =>
              import('@app/account-settings/app-account-settings-page'),
            loader: () =>
              queryClient.ensureQueryData(getAccountSettingsOptions()),
            children: [
              {
                index: true,
                element: <Fragment />,
                middleware: [
                  () => {
                    throw redirect('/account-settings/general');
                  },
                ],
              },
              {
                path: 'general',
                lazy: async () => {
                  const {GeneralSettingsPanel} =
                    await import('@app/account-settings/app-account-settings-page');
                  return {Component: GeneralSettingsPanel};
                },
              },
              {
                path: 'security',
                lazy: async () => {
                  const {SecuritySettingsPanel} =
                    await import('@app/account-settings/app-account-settings-page');
                  return {Component: SecuritySettingsPanel};
                },
              },
              {
                path: 'integrations',
                lazy: () =>
                  import('@app/account-settings/integrations-page'),
              },
              {
                path: 'verification',
                lazy: () => import('@app/account-settings/kyc/kyc-page'),
              },
              {
                path: 'receiving-accounts',
                lazy: () => import('@app/account-settings/receiving-accounts-page'),
              },
              {
                path: 'payouts',
                loader: () => redirect('/account-settings/receiving-accounts', 308),
              },
              {
                path: 'api-keys',
                lazy: () => import('@app/account-settings/access-tokens-page'),
                middleware: [
                  () => {
                    if (!auth.hasPermission('api.access')) {
                      throw redirect('/account-settings/general');
                    }
                  },
                ],
              },

              // billing
              {
                path: 'billing',
                lazy: () =>
                  import('@app/account-settings/app-billing-page-layout'),
                handle: {billingRoutePrefix: '/account-settings'}, // for generating breadcrumbs, see billing-page-routes.tsx
                children: billingPageChildRoutes({
                  indexRoute: {
                    lazy: () =>
                      import('@app/account-settings/billing/billing-page'),
                  },
                }),
              },

              // workspaces
              {
                path: 'workspaces',
                lazy: () => import('@common/workspace/workspaces-datatable'),
                loader: () =>
                  queryClient.ensureQueryData(listWorkspacesOptions()),
              },
              {
                path: 'workspaces/:workspaceId',
                lazy: () =>
                  import('@common/workspace/workspace-page/workspace-page'),
                loader: async ({params}) => {
                  await Promise.all([
                    queryClient.ensureQueryData(
                      retrieveWorkspaceOptions(Number(params.workspaceId!)),
                    ),
                    queryClient.ensureQueryData(listWorkspaceRolesOptions()),
                  ]);
                },
                children: [
                  {
                    index: true,
                    lazy: () =>
                      import('@common/workspace/workspace-page/workspace-members-table'),
                  },
                  {
                    path: 'invites',
                    lazy: () =>
                      import('@common/workspace/workspace-page/workspace-invites-table'),
                  },
                  {
                    path: 'payouts',
                    lazy: () =>
                      import('@common/workspace/workspace-page/workspace-payouts-page'),
                    loader: async ({params}) => {
                      await queryClient.ensureQueryData(
                        retrieveWorkspaceOptions(Number(params.workspaceId!)),
                      );
                    },
                  },
                ],
              },

              // webhooks
              {
                path: 'webhooks',
                lazy: () =>
                  import('@app/account-settings/webhooks/webhooks-list-page'),
              },
              {
                path: 'webhooks/new',
                lazy: () =>
                  import('@app/account-settings/webhooks/create-webhook-page'),
              },
              {
                path: 'webhooks/:webhookId',
                lazy: () =>
                  import('@app/account-settings/webhooks/webhook-details-page'),
                loader: ({params}) =>
                  queryClient.ensureQueryData(
                    retrieveWebhookOptions(params.webhookId!),
                  ),
                children: [
                  {
                    index: true,
                    lazy: () =>
                      import('@app/account-settings/webhooks/webhook-attempts-page'),
                    loader: ({params}) =>
                      queryClient.ensureQueryData(
                        listWebhookAttemptsOptions(params.webhookId!),
                      ),
                  },
                  {
                    path: 'settings',
                    lazy: () =>
                      import('@app/account-settings/webhooks/webhook-settings-page'),
                  },
                ],
              },
              {
                path: 'webhooks/:webhookId/logs/:attemptId',
                lazy: () =>
                  import('@app/account-settings/webhooks/webhook-attempt-details-page'),
                loader: ({params}) =>
                  queryClient.ensureQueryData(
                    retrieveWebhookAttemptOptions(
                      params.webhookId!,
                      params.attemptId!,
                    ),
                  ),
              },
            ],
          },
        }),
        ...notificationRoutes,
        ...(legacyDashboardRedirects as unknown as typeof dashboardRoutes),
        ...(legacyPortalRedirects as unknown as typeof dashboardRoutes),
        ...dashboardRoutes,
        ...agentRoutes,
        ...helpCenterRoutes,
        ...adminRoutes,
        ...checkoutRoutes,

        // pricing and common billing overrides
        {
          path: 'billing',
          element: <Fragment />,
          middleware: [
            () => {
              throw redirect('/account-settings/billing');
            },
          ],
        },
        {
          path: 'pricing',
          lazy: () => import('@app/landing/pricing-page'),
          loader: () => queryClient.ensureQueryData(listProductsOptions()),
        },

        {
          path: accountPurchasesPath,
          loader: accountPurchaseLoader,
          lazy: () => import('@app/digital-products/public/order-lookup-page'),
        },
        {
          path: accountPurchasesPath + '/courses/:courseId',
          loader: accountPurchaseLoader,
          lazy: () => import('@app/dashboard/my-learning/course-learn-page'),
        },
        {
          path: accountPurchasesPath + '/courses/:courseId/lessons/:lessonId',
          loader: accountPurchaseLoader,
          lazy: () => import('@app/dashboard/my-learning/lesson-player-page'),
        },
        {
          path: accountPurchasesPath + '/downloads/:orderId',
          loader: accountPurchaseLoader,
          lazy: () => import('@app/digital-products/public/portal-download-detail-page'),
        },
        {
          path: accountPurchasesPath + '/audio/:orderId',
          loader: accountPurchaseLoader,
          lazy: () => import('@app/digital-products/public/portal-audio-player-page'),
        },
        {
          path: 'myportal/orders',
          loader: ({request}: LoaderFunctionArgs) => {
            const url = new URL(request.url);
            url.searchParams.set('section', 'orders');
            return redirect((url.searchParams.get('recovery') === '1' ? '/myportal' : accountPurchasesPath) + url.search);
          },
        },
        {
          path: 'myportal',
          loader: legacyPurchaseLoader,
          lazy: () => import('@app/digital-products/public/order-lookup-page'),
        },
        {
          path: 'myportal/messages',
          lazy: () => import('@app/messaging/messaging-page'),
        },
        {
          path: 'myportal/messages/:conversationId',
          lazy: () => import('@app/messaging/messaging-page'),
        },
        {
          path: 'myportal/purchases',
          loader: legacyPurchaseLoader,
          lazy: () => import('@app/digital-products/public/order-lookup-page'),
        },
        {
          path: 'myportal/courses/:courseId',
          loader: legacyPurchaseLoader,
          lazy: () => import('@app/dashboard/my-learning/course-learn-page'),
        },
        {
          path: 'myportal/courses/:courseId/lessons/:lessonId',
          loader: legacyPurchaseLoader,
          lazy: () => import('@app/dashboard/my-learning/lesson-player-page'),
        },
        {
          path: 'myportal/downloads/:orderId',
          loader: legacyPurchaseLoader,
          lazy: () =>
            import(
              '@app/digital-products/public/portal-download-detail-page'
            ),
        },
        {
          path: 'myportal/audio/:orderId',
          loader: legacyPurchaseLoader,
          lazy: () =>
            import('@app/digital-products/public/portal-audio-player-page'),
        },
        {
          path: 'myportal/tickets',
          lazy: () =>
            import('@app/digital-products/public/portal-tickets-layout'),
          children: [
            {
              index: true,
              lazy: () =>
                import(
                  '@app/help-center/tickets-portal/ticklets-table/tickets-table-page'
                ),
              loader: customerTicketsIndexLoader,
            },
            {
              path: 'new',
              lazy: () =>
                import(
                  '@app/help-center/tickets-portal/new-ticket-page/new-ticket-page'
                ),
              loader: customerNewTicketLoader,
            },
            {
              path: ':conversationId',
              lazy: () =>
                import(
                  '@app/help-center/tickets-portal/ticket-page/ticket-page'
                ),
              loader: customerTicketShowLoader,
            },
          ],
        },
        ...commonRoutes,
        {
          path: '/link-pages/:pageId/preview',
          lazy: () => import('@app/dashboard/link-pages/preview-link-page'),
          loader: ({params}) =>
            queryClient.ensureQueryData(
              retrieveLinkPageOptions(Number(params.pageId!)),
            ),
        },
        {
          path: '*',
          lazy: () => import('@app/short-links/linkeable-renderer'),
        },
      ],
    },
  ],
  {
    basename: getBootstrapData().settings.html_base_uri,
  },
);
