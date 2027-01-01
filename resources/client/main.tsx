import {Biolink} from '@app/gen/schemas/biolink';
import type {Biolink as Store} from '@app/gen/schemas/biolink';
import {CustomPage} from '@app/gen/schemas/custom-page';
import {Folder} from '@app/gen/schemas/folder';
import {Link as LinkType} from '@app/gen/schemas/link';
import {ListProducts200} from '@app/gen/schemas/list-products200';
import {LandingPageContent} from '@app/landing/landing-page-content';
import type {
  DigitalProductOrderSuccessPageData,
  DigitalProductPageData,
} from '@app/digital-products/public/digital-product-public-pages';
import type {HcLandingPageData} from '@app/help-center/homepage/hc-landing-page-data';
import type {CategoryPageData} from '@app/help-center/categories/category-page-data';
import type {ArticlePageData} from '@app/help-center/articles/article-page/article-page-data';
import type {UpdateArticlePageData} from '@app/help-center/articles/article-editor/update-article-page-data';
import type {SearchArticlesResponse} from '@app/help-center/search/search-articles-response';
import type {PublicServicePageData} from '@app/services/public/service-types';
import {BaseBackendBootstrapData} from '@common/core/base-backend-bootstrap-data';
import {isGuestAuthEntryPath, preloadGuestAuthPage} from '@app/auth/auth-entry-paths';
import {isCreatorDashboardEntry} from '@app/dashboard/dashboard-entry-paths';
import {isAdminEntry} from '@app/admin/admin-entry-paths';
import {isPublicBuyerEntry, loadPublicBuyerRoute} from '@app/public-buyer-entry';
import {getSettingsPreviewMode} from '@common/admin/settings/preview/use-settings-preview-mode';
import {BaseBackendSettings} from '@common/core/settings/base-backend-settings';
import {ignoredSentryErrors} from '@common/http/errors/ignored-sentry-errors';
import {SectionConfig} from '@common/ui/landing-page/landing-page-config';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {rootEl} from '@ui/root-el';
import {PartialRecord} from '@ui/utils/ts/partial-record';
import {createRoot, RootOptions} from 'react-dom/client';
import './app.css';

declare module '@ui/bootstrap-data/bootstrap-data' {
  interface BootstrapData extends BaseBackendBootstrapData {
    stores: Store[];
    biolinks?: Store[];
    /**
     * Canonical creator-sellable product file formats, served from
     * App\Storefront\ProductFileFormats. Optional so older cached pages
     * keep working; consumers must fall back to uploading_types.
     */
    telegram_access_enabled?: boolean;
    telegram_access_sales_enabled?: boolean;
    telegram_access_bot_username?: string;
    product_file_formats?: Record<
      'digital' | 'ebook' | 'audio' | 'course',
      {extensions: string[]; accept: string; hint: string}
    >;
    /**
     * Canonical price policy, served from
     * App\Storefront\ProductSettings. Null limits mean unlimited —
     * never ETB 0. Optional so older cached pages keep working;
     * consumers must fall back to "no minimum" when absent.
     */
    product_price_policy?: {
      min_price_cents: number | null;
      max_price_cents: number | null;
      free_products_allowed: boolean;
    };
    loaders?: {
      landingPage?: {
        products: ListProducts200;
        sections?: SectionConfig[];
        stats: {
          links: number;
          qrCodes: number;
          clicks: number;
          users: number;
        };
      };
      customPage?: {data: CustomPage};
      linkeablePage?: {
        data: LinkType | Folder | Biolink;
        lockedDetail?: boolean;
      };
      digitalProductPage?: {
        data: DigitalProductPageData;
      };
      digitalProductOrderSuccessPage?: {
        data: DigitalProductOrderSuccessPageData;
      };
      servicePage?: {
        data: PublicServicePageData;
      };
      hcLandingPage?: HcLandingPageData;
      categoryPage?: CategoryPageData;
      articlePage?: ArticlePageData;
      updateArticle?: UpdateArticlePageData;
      searchArticles?: SearchArticlesResponse;
    };
  }
}

declare module '@ui/settings/settings' {
  interface Settings extends BaseBackendSettings {
    unsplash_is_setup?: boolean;
    homepage: {
      appearance: LandingPageContent;
      type: 'loginPage' | 'registerPage' | string;
      value?: string;
    };
    dashboard?: {
      homepage?: string;
    };
    links?: {
      gchart_api_key?: string;
      back_half_min?: number;
      back_half_max?: number;
      back_half_content?: string;
      redirect_time?: number;
      enable_type?: boolean;
      default_type?: LinkType['type'];
      min_len?: number;
      max_len?: number;
      retargeting?: boolean;
      pixels?: boolean;
      dash_footer?: boolean;
      homepage_stats?: boolean;
      homepage_pricing?: boolean;
      blacklist?: {
        domains?: string[];
        keywords?: string[];
      };
      phishtank_key?: string;
      subdomain_matching?: boolean;
    };
    biolink: {
      show_branding?: boolean;
      branding_img?: string;
    };
    store: {
      show_branding?: boolean;
      branding_img?: string;
    };
    kyc?: {
      enabled?: boolean;
      selfie_verification?: boolean;
    };
    storefront?: {
      reviews_enabled?: boolean;
    };
    modules?: Record<
      'ai' | 'envato' | 'livechat',
      {installed?: boolean; setup?: boolean}
    >;
    websockets_setup?: boolean;
    // Help center + support surfaces (BeDesk-native).
    hcLanding?: Record<string, any>;
    hc?: Record<string, any>;
    articles?: Record<string, any>;
    article?: {hide_new_ticket_link?: boolean; [key: string]: any};
    tickets?: Record<string, any>;
    chatPage?: Record<string, any>;
    // Optional LiveChat / AI addons.
    chatWidget?: Record<string, any>;
    lc?: Record<string, any>;
    aiAgent?: Record<string, any>;
    envato?: Record<string, any>;
    ads?: {
      biolink_top?: string;
      splash_top?: string;
      splash_bottom?: string;
      dashboard?: string;
      frame?: string;
      landing?: string;
      link_page?: string;
      disable?: boolean;
    };
    captcha?: BaseBackendSettings['captcha'] & {
      enable?: PartialRecord<
        'landing_new_link' | 'register' | 'contact' | 'new_ticket',
        boolean
      >;
    };
  }
}

const data = getBootstrapData();
// canonical stores, keep deprecated biolinks alias for compat
(data as unknown as {stores?: Store[]; biolinks?: Store[]}).stores =
  (data as unknown as {stores?: Store[]; biolinks?: Store[]}).biolinks ??
  (data as unknown as {stores?: Store[]}).stores;
(data as unknown as {biolinks?: Store[]}).biolinks = (
  data as unknown as {stores: Store[]}
).stores;
// Keep each dynamic import in its own await branch. The production bundler
// can otherwise combine a conditional import into one preload helper whose
// dependency list is the union of every branch, defeating route isolation.
async function selectApplication() {
  const path = window.location.pathname;
  const insidePreview = getSettingsPreviewMode().isInsideSettingsPreview;
  if (!data.user && !insidePreview && isGuestAuthEntryPath(path)) {
    // Cold login/signup no longer waits for the entire guest shell before
    // requesting its form. Leave guard evaluation and error recovery to the router.
    void preloadGuestAuthPage(path).catch(() => {});
    const {GuestAuthApp} = await import('@app/guest-auth-app');
    return GuestAuthApp;
  }
  if (isAdminEntry(path, data, insidePreview)) {
    const {AdminApp} = await import('@app/admin-app');
    return AdminApp;
  }
  if (isCreatorDashboardEntry(path, data, insidePreview)) {
    const {CreatorDashboardApp} = await import('@app/creator-dashboard-app');
    return CreatorDashboardApp;
  }
  if (isPublicBuyerEntry(path, window.location.search, data, insidePreview)) {
    // The server has already resolved this public route. Fetch its renderer
    // alongside the buyer shell instead of waiting for the router to mount.
    // The router owns the error boundary; a speculative failure must not
    // prevent the shell from starting or its recovery UI from rendering.
    void loadPublicBuyerRoute(data.loaders).catch(() => {});
    const {PublicBuyerApp} = await import('@app/public-buyer-app');
    return PublicBuyerApp;
  }
  const publicLanding = !data.user && (
    (path === '/' && !!data.loaders?.landingPage && data.settings.homepage?.type !== 'loginPage') ||
    ['/hc', '/help'].includes(path)
  ) && !insidePreview;
  if (publicLanding && path === '/') {
    const {PublicHomeApp} = await import('@app/public-home-app');
    return PublicHomeApp;
  }
  if (publicLanding) {
    const {PublicHelpApp} = await import('@app/public-help-app');
    return PublicHelpApp;
  }
  const {FullApplication} = await import('@app/full-application');
  return FullApplication;
}

async function mountApplication() {
  const application = selectApplication();

  // Monitoring is optional. A slow or failed telemetry chunk must never
  // prevent the main application or the server-rendered homepage from loading.
  const sentryDsn = data.settings.logging.sentry_public;
  const monitoring = sentryDsn && import.meta.env.PROD
    ? import('@sentry/react').then(Sentry => {
        Sentry.init({
          dsn: sentryDsn,
          integrations: [Sentry.browserTracingIntegration()],
          tracesSampleRate: 0.2,
          ignoreErrors: ignoredSentryErrors,
          release: data.sentry_release,
          environment: data.sentry_environment,
        });
        return Sentry;
      }).catch(error => {
        console.warn('Monitoring initialization failed', error);
        return undefined;
      })
    : Promise.resolve(undefined);
  const options: RootOptions = {
    onUncaughtError(error, errorInfo) {
      console.warn('Uncaught error', error, errorInfo.componentStack);
      void monitoring.then(Sentry => Sentry?.reactErrorHandler()(error, errorInfo));
    },
    onCaughtError(error, errorInfo) {
      void monitoring.then(Sentry => {
        if (Sentry) Sentry.reactErrorHandler()(error, errorInfo);
        else console.error('Caught error', error);
      });
    },
    onRecoverableError(error, errorInfo) {
      void monitoring.then(Sentry => Sentry?.reactErrorHandler()(error, errorInfo));
    },
  };

  const Application = await application;

  // Shared stacking boundary for Base UI portal components from shadcn/Cubby UI.
  rootEl.classList.add('root');
  createRoot(rootEl, options).render(<Application />);
}

void mountApplication().catch(error => {
  // Preserve any server-rendered content. The boot fallback offers a retry
  // when there is no server preview instead of leaving an endless spinner.
  console.error('Application startup failed', error);
  document.querySelector<HTMLElement>('[data-app-loading]')?.setAttribute('data-app-load-failed', '');
});
