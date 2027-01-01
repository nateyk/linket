import {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {brandingLogoUrl} from '@common/ui/navigation/navbar/branding-logo-url';
import {
  biolinkSurfaceEdgeClassName,
  biolinkSurfaceClassName,
  biolinkBackLinkClassName,
  biolinkDialogCloseClassName,
  biolinkDialogSurfaceClassName,
  biolinkFormFieldClassName,
  resolveBiolinkButtonAppearance,
  resolveBiolinkContainerRadius,
  resolveBiolinkPublicAppearanceStyle,
  shouldUseLightBiolinkLogo,
} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {Background} from '@app/short-links/renderers/biolink-renderer/biolink-background';
import {ProductGallery} from '@app/digital-products/public/product-page/product-gallery';
import {ProductSamplePdf} from '@app/digital-products/public/product-page/product-sample-pdf';
import {
  ProductSamplePlayer,
  ProductSampleStage,
  ProductSampleTracklist,
} from '@app/digital-products/public/product-page/product-sample-player';
import {ProductOverview} from '@app/digital-products/public/product-page/product-overview';
import {ProductPricingCard} from '@app/digital-products/public/product-page/product-pricing-card';
import {isSuccessfulFreeCheckoutResponse} from './free-checkout-response';
import {normalizeBuyerPhone} from './buyer-phone';
import {ProductSummary} from '@app/digital-products/public/product-page/product-summary';
import {
  ProductTabs,
  type ProductTabSection,
} from '@app/digital-products/public/product-page/product-tabs';
import {
  biolinkAccordionContent,
  biolinkAccordionItem,
  biolinkAccordionRoot,
  biolinkAccordionTrigger,
  biolinkSectionTitle,
  biolinkSurfaceCard,
} from '@app/digital-products/public/product-page/surface';
import {Accordion} from '@shadcn/accordion/accordion';
import {Alert} from '@shadcn/alert/alert';
import {Button, buttonVariants} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Dialog} from '@shadcn/dialog/dialog';
import {Field} from '@shadcn/forms/field';
import {Input} from '@shadcn/forms/input/input';
import {Spinner} from '@shadcn/spinner/spinner';
import {apiClient} from '@common/http/query-client';
import {loadFonts} from '@ui/fonts/font-picker/load-fonts';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {formatMoney as formatPrice} from '@ui/i18n/format-money';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {useSettings} from '@ui/settings/use-settings';
import {useIsDarkMode} from '@ui/themes/use-is-dark-mode';
import {cn} from '@ui/utils/cn';
import {MotionConfig} from 'framer-motion';
import {
  ArrowLeftIcon,
  BookOpenIcon,
  CheckCircle2Icon,
  ClockIcon,
  DownloadIcon,
  FileDownIcon,
  FileIcon,
  LockKeyholeIcon,
  MailIcon,
  RefreshCwIcon,
  ShoppingBagIcon,
  XIcon,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {Link} from 'react-router';
import {productTypeIcon} from './product-page/product-type';
import {
  ProductReviewsBlock,
  type ProductReviewsSummary,
} from './product-reviews-block';

export type PublicDigitalProduct = {
  id: number;
  title: string;
  description?: string | null;
  learning_outcomes?: string[] | null;
  price_cents: number;
  can_buy?: boolean;
  payment_mode?: 'chapa' | 'free' | 'unavailable';
  currency: string;
  type?: string;
  is_course?: boolean;
  course_id?: number | null;
  lessons_count?: number | null;
  chapters_count?: number | null;
  cover?: {url: string} | null;
  files_count?: number;
  telegram_duration_days?: number | null;
  samples?: PublicProductSample[];
};

export type PublicProductSample = {
  id: number;
  title?: string | null;
  kind: 'audio' | 'pdf';
  position: number;
  duration_ms?: number | null;
  url: string;
};

export type PublicBiolink = {
  id: number;
  name: string;
  short_url?: string | null;
  is_verified?: boolean;
  profile_config?: {
    display_name?: string | null;
    avatar_url?: string | null;
  } | null;
};

export type PublicCreator = {
  name?: string | null;
  avatar?: string | null;
  verified?: boolean;
};

export type DigitalProductPageData = {
  biolink: PublicBiolink;
  appearance?: BiolinkAppearanceConfig | null;
  creator?: PublicCreator | null;
  product: PublicDigitalProduct;
  checkout_endpoint?: string;
  back_url?: string | null;
  reviews_enabled?: boolean;
};

export type DigitalProductDownload = {
  id: number | string;
  name: string;
  url: string;
  remaining_downloads?: number | null;
};

export type DigitalProductOrder = {
  id: string;
  uuid: string;
  status: string;
  payment_provider?: 'chapa' | 'stripe' | null;
  buyer_name?: string | null;
  buyer_email?: string | null;
  currency?: string;
  gross_amount_cents?: number;
  paid_at?: string | null;
  receipt_sent_at?: string | null;
  product_title?: string | null;
  downloads?: DigitalProductDownload[];
  checkout_url?: string | null;
  cancel_endpoint?: string | null;
};

export type DigitalProductOrderSuccessPageData = DigitalProductPageData & {
  order: DigitalProductOrder;
  status_endpoint?: string;
  retry_url?: string;
};

export function PublicDigitalProductPage({
  data,
  previewOnly = false,
  previewCurriculum,
  previewSamples = [],
}: {
  data: DigitalProductPageData;
  previewOnly?: boolean;
  previewCurriculum?: CurriculumChapter[];
  previewSamples?: Array<{kind: 'audio' | 'pdf'; title: string}>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [buyerDialogOpen, setBuyerDialogOpen] = useState(false);
  const [freeOrder, setFreeOrder] = useState<DigitalProductOrder>();
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const confirmationButtonRef = useRef<HTMLButtonElement>(null);
  const freeCheckoutComplete = !!freeOrder;
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerError, setBuyerError] = useState<'name' | 'email' | 'phone'>();
  const checkoutInFlight = useRef(false);
  const [checkoutFailed, setCheckoutFailed] = useState(false);
  const [reviewsSummary, setReviewsSummary] = useState<ProductReviewsSummary>();
  const isCourse = !!data.product.is_course;
  const checkoutCancelled =
    !previewOnly && new URLSearchParams(window.location.search).get('checkout') === 'cancelled';
  const buttonAppearance = resolveBiolinkButtonAppearance(data.appearance);
  const buyActionRef = useRef<HTMLDivElement | null>(null);
  const [railInView, setRailInView] = useState(true);

  // The pricing rail is only sticky from lg up, so on phones the buy
  // action scrolls away while the rest of the rail (includes, trust note)
  // is still on screen. Watch the button itself. A cancelled or failed
  // return also keeps the bar up. The bar steps aside while the buyer
  // dialog is open.
  useEffect(() => {
    const action = buyActionRef.current;
    if (!action || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setRailInView(entry.isIntersecting),
      {threshold: 0},
    );
    observer.observe(action);
    return () => observer.disconnect();
  }, []);

  const beginCheckout = async () => {
    // A completed free claim must never be re-submitted (also guard rapid
    // double-clicks while the first checkout request is in flight).
    if (previewOnly) return;
    if (submitting || freeCheckoutComplete) return;
    if (checkoutInFlight.current) return;
    if (buyerName.trim().length < 2) {
      setBuyerError('name');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(buyerEmail.trim())) {
      setBuyerError('email');
      return;
    }
    const normalizedPhone = normalizeBuyerPhone(buyerPhone);
    if (normalizedPhone === null) {
      setBuyerError('phone');
      return;
    }
    if (data.product.payment_mode === 'unavailable') {
      setCheckoutFailed(true);
      return;
    }

    checkoutInFlight.current = true;
    setSubmitting(true);
    setCheckoutFailed(false);
    setBuyerError(undefined);

    try {
      const response = await apiClient.post(
        data.checkout_endpoint ??
          `/api/v1/digital-products/${data.product.id}/checkout`,
        {
          buyer_name: buyerName.trim(),
          buyer_email: buyerEmail.trim(),
          buyer_phone: normalizedPhone || undefined,
        },
      );
      const payload = response.data;

      // Free orders are fulfilled on the server. Never redirect free buyers to a hosted checkout.
      if (data.product.payment_mode === 'free') {
        if (!isSuccessfulFreeCheckoutResponse(data.product.payment_mode, payload)) {
          throw new Error('Free checkout was not confirmed.');
        }
        setBuyerDialogOpen(false);
        setFreeOrder({
          id: payload.order_id,
          uuid: payload.order_id,
          status: payload.status,
        });
        setConfirmationOpen(true);
        checkoutInFlight.current = false;
        setSubmitting(false);
        return;
      }

      const checkoutUrl = payload?.checkout_url ?? payload?.data?.checkout_url;
      if (typeof checkoutUrl !== 'string' || new URL(checkoutUrl).protocol !== 'https:') {
        throw new Error('Checkout could not be started.');
      }

      window.location.assign(checkoutUrl);
    } catch {
      checkoutInFlight.current = false;
      setCheckoutFailed(true);
      setSubmitting(false);
    }
  };

  const audioSamples = (previewOnly ? [] : data.product.samples ?? []).filter(
    sample => sample.kind === 'audio' && sample.url,
  );
  const pdfSample = (previewOnly ? [] : data.product.samples ?? []).find(
    sample => sample.kind === 'pdf' && sample.url,
  );
  const tabSections = productTabSections({
    data, audioSamples, pdfSample, previewOnly, previewCurriculum, previewSamples,
    onReviewsSummary: setReviewsSummary,
  });

  const summary = (
    <Card.Content
      className={cn(
        'flex min-w-0 flex-col p-5',
        isCourse ? 'sm:p-6' : 'gap-6 sm:p-7',
      )}
    >
      <ProductSummary
        product={data.product}
        creator={data.creator}
        biolink={data.biolink}
        reviews={reviewsSummary}
      />
    </Card.Content>
  );

  return (
    <PublicProductShell
      appearance={data.appearance}
      backUrl={data.back_url}
      backLabel={<Trans message="Back to bio" />}
      wide
      previewOnly={previewOnly}
    >
      <div
        className="flex w-full flex-col gap-4 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:gap-5 lg:pb-0"
        // The buyer dialog is a true modal (Dialog.Root defaults to
        // modal, re-stated below): while it is open the page behind must
        // never be focusable or operable — belt-and-suspenders alongside
        // Base UI's own focus trap, so a keyboard/SR buyer cannot reach the
        // very Buy button the dialog sits on.
        inert={buyerDialogOpen || confirmationOpen || undefined}
      >
        {freeCheckoutComplete && (
          <Button
            ref={confirmationButtonRef}
            variant="outline"
            className="w-fit"
            onClick={() => setConfirmationOpen(true)}
          >
            <Trans message="View confirmation" />
          </Button>
        )}
        <ProductSamplePlayer samples={audioSamples}>
        <div
          className={cn(
            'grid min-w-0 items-start gap-5 lg:gap-6',
            'lg:grid-cols-[minmax(0,1fr)_clamp(18rem,30%,22rem)]',
          )}
        >
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <Card.Root
              className={cn(
                biolinkSurfaceCard,
                resolveBiolinkContainerRadius(data.appearance).className,
              )}
            >
              {audioSamples.length > 0 ? (
                <ProductSampleStage
                  product={data.product}
                  appearance={data.appearance}
                />
              ) : !isCourse || data.product.cover?.url ? (
                <ProductGallery product={data.product} />
              ) : null}
              {summary}
            </Card.Root>
          </div>

          <aside className="min-w-0 lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <ProductPricingCard
              product={data.product}
              appearance={data.appearance}
              checkoutCancelled={checkoutCancelled}
              checkoutFailed={checkoutFailed}
              submitting={submitting}
              completed={freeCheckoutComplete}
              previewOnly={previewOnly}
              onBuy={() => { if (!previewOnly) setBuyerDialogOpen(true); }}
              actionRef={buyActionRef}
            />
          </aside>

          <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-2">
            <ProductTabs appearance={data.appearance} sections={tabSections} />
          </div>
        </div>
        </ProductSamplePlayer>

        {!previewOnly && (
        <div
          className={cn(
            biolinkSurfaceClassName,
            resolveBiolinkContainerRadius(data.appearance).className,
            'fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 mx-auto max-w-xl p-3 transition-[transform,visibility] duration-150 ease-in-out motion-reduce:transition-none lg:hidden',
            freeCheckoutComplete
              ? 'invisible translate-y-full'
              : !railInView || checkoutCancelled || checkoutFailed
                ? buyerDialogOpen
                  ? 'invisible translate-y-full'
                  : 'visible translate-y-0'
                : 'invisible translate-y-full',
          )}
        >
          <div className="flex items-center justify-between gap-4">
            <span className="min-w-0 truncate text-base font-semibold tabular-nums">
              {data.product.payment_mode === 'free' ? (
                <Trans message="Free" />
              ) : (
                formatPrice(data.product.price_cents, data.product.currency)
              )}
            </span>
            <Button
              variant="ghost"
              className={cn('h-auto min-h-11 max-w-2/3 whitespace-normal', buttonAppearance.className)}
              style={buttonAppearance.style}
              size="lg"
              disabled={previewOnly || submitting || data.product.can_buy === false || freeCheckoutComplete}
              onClick={() => { if (!previewOnly) setBuyerDialogOpen(true); }}
            >
              {data.product.payment_mode === 'free' ? (
                <ShoppingBagIcon aria-hidden="true" />
              ) : (
                <LockKeyholeIcon aria-hidden="true" />
              )}
              {data.product.can_buy === false ? (
                <Trans message="Temporarily unavailable" />
              ) : data.product.payment_mode === 'free' ? (
                <Trans message="Get for free" />
              ) : (
                <Trans message="Buy now" />
              )}
            </Button>
          </div>
        </div>
        )}
      </div>
      {!previewOnly && <BuyerDetailsDialog
        appearance={data.appearance}
        product={data.product}
        biolink={data.biolink}
        creator={data.creator}
        open={buyerDialogOpen}
        submitting={submitting}
        name={buyerName}
        email={buyerEmail}
        phone={buyerPhone}
        error={buyerError}
        checkoutFailed={checkoutFailed}
        onOpenChange={setBuyerDialogOpen}
        onNameChange={setBuyerName}
        onEmailChange={setBuyerEmail}
        onPhoneChange={setBuyerPhone}
        onSubmit={() => void beginCheckout()}
      />}
      {freeOrder && (
        <OrderConfirmationDialog
          data={data}
          order={freeOrder}
          free
          open={confirmationOpen}
          finalFocus={confirmationButtonRef}
          onOpenChange={setConfirmationOpen}
        />
      )}
    </PublicProductShell>
  );
}

type PrivateSample = {kind: 'audio' | 'pdf'; title: string};

function PrivateSampleMetadata({samples}: {samples: PrivateSample[]}) {
  return (
    <Card.Root className={biolinkSurfaceCard}>
      <Card.Content className="flex min-w-0 flex-col gap-3 p-5">
        <h2 className={biolinkSectionTitle}><Trans message="Samples" /></h2>
        <ul className="flex min-w-0 flex-col divide-y">
          {samples.map((sample, index) => (
            <li key={index} className="min-w-0 py-2 text-sm [overflow-wrap:anywhere]">
              {sample.title || (sample.kind === 'audio' ? <Trans message="Audio sample" /> : <Trans message="Sample PDF" />)}
            </li>
          ))}
        </ul>
        <p className="text-xs text-[var(--biolink-muted-text)]"><Trans message="Sample playback and downloads are unavailable in this private preview." /></p>
      </Card.Content>
    </Card.Root>
  );
}

function productTabSections({data, audioSamples, pdfSample, previewOnly, previewCurriculum, previewSamples, onReviewsSummary}: {
  data: DigitalProductPageData;
  audioSamples: PublicProductSample[];
  pdfSample?: PublicProductSample;
  previewOnly: boolean;
  previewCurriculum?: CurriculumChapter[];
  previewSamples: PrivateSample[];
  onReviewsSummary: (summary: ProductReviewsSummary) => void;
}) {
  const tabSections: ProductTabSection[] = [];

  // The overview card always renders: even with no description or learning
  // outcomes it carries the system FAQ (receipt, Purchases, formats,
  // guest checkout), which must stay reachable pre-purchase.
  tabSections.push({
    value: 'overview',
    label: <Trans message="Overview" />,
    content: <ProductOverview product={data.product} previewOnly={previewOnly} />,
  });

  if (audioSamples.length > 0 || pdfSample) {
    const hasAudio = audioSamples.length > 0;
    tabSections.push({
      value: 'sample',
      label: hasAudio ? (
        <Trans message="Samples" />
      ) : (
        <Trans message="Sample" />
      ),
      content:
        hasAudio && pdfSample ? (
          <div className="flex min-w-0 flex-col gap-5">
            <ProductSampleTracklist appearance={data.appearance} />
            <ProductSamplePdf
              sample={pdfSample}
              appearance={data.appearance}
            />
          </div>
        ) : hasAudio ? (
          <ProductSampleTracklist appearance={data.appearance} />
        ) : (
          <ProductSamplePdf
            sample={pdfSample!}
            appearance={data.appearance}
          />
        ),
    });
  }

  if (previewOnly && previewSamples.length) {
    tabSections.push({
      value: 'sample',
      label: <Trans message="Samples" />,
      content: <PrivateSampleMetadata samples={previewSamples} />,
    });
  }

  if (data.product.is_course && (previewOnly || data.product.course_id)) {
    tabSections.push({
      value: 'curriculum',
      label: <Trans message="Curriculum" />,
      content: (
        previewOnly ? (
          <CurriculumContent chapters={previewCurriculum ?? []} />
        ) : (
          <CourseCurriculum courseId={data.product.course_id!} appearance={data.appearance} />
        )
      ),
    });
  }

  if (!previewOnly && data.reviews_enabled !== false) {
    tabSections.push({
      value: 'reviews',
      label: <Trans message="Reviews" />,
      content: (
        <Card.Root className={biolinkSurfaceCard}>
          <Card.Content className="flex min-w-0 flex-col gap-4 p-5 sm:p-6">
            <ProductReviewsBlock
              product={data.product}
              biolinkId={data.biolink.id}
              appearance={data.appearance}
              onSummary={onReviewsSummary}
            />
          </Card.Content>
        </Card.Root>
      ),
    });
  }

  return tabSections;
}

export function PublicDigitalProductOrderSuccessPage({
  data,
}: {
  data: DigitalProductOrderSuccessPageData;
}) {
  const [order, setOrder] = useState(data.order);
  const [refreshError, setRefreshError] = useState(false);
  const [cancelError, setCancelError] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const cancelInFlight = useRef(false);
  const requestVersion = useRef(0);
  const refreshing = useRef(false);
  const [confirmationOpen, setConfirmationOpen] = useState(true);
  const confirmationButtonRef = useRef<HTMLButtonElement>(null);
  const paid = ['paid', 'fulfilled', 'completed'].includes(order.status);
  const closed = ['cancelled', 'expired', 'failed_verification', 'failed', 'refunded'].includes(order.status);
  const buttonAppearance = resolveBiolinkButtonAppearance(data.appearance);

  const refreshOrder = useCallback(async () => {
    // A slow response must survive the next polling tick or manual refresh.
    if (cancelInFlight.current || refreshing.current) return;
    setRefreshError(false);

    if (!data.status_endpoint) {
      window.location.reload();
      return;
    }

    refreshing.current = true;
    const version = ++requestVersion.current;
    try {
      const {data: payload} = await apiClient.get(data.status_endpoint);
      const nextOrder = payload?.data?.order ?? payload?.order ?? payload?.data;
      if (version === requestVersion.current && nextOrder && typeof nextOrder === 'object') {
        setCancelError(false);
        setOrder(current => ({...current, ...nextOrder}));
      }
    } catch {
      if (version === requestVersion.current) setRefreshError(true);
    } finally {
      if (version === requestVersion.current) refreshing.current = false;
    }
  }, [data.status_endpoint]);

  const cancelCheckout = async () => {
    if (cancelInFlight.current || !order.cancel_endpoint || !data.status_endpoint) return;
    const reference = new URL(data.status_endpoint, window.location.origin).searchParams.get('tx_ref');
    if (!reference) return;

    cancelInFlight.current = true;
    requestVersion.current++;
    refreshing.current = false;
    setCancelling(true);
    setCancelError(false);
    try {
      const response = await apiClient.post(order.cancel_endpoint, {tx_ref: reference});
      setOrder(current => ({...current, ...response.data.data}));
    } catch {
      setCancelError(true);
    } finally {
      cancelInFlight.current = false;
      setCancelling(false);
    }
  };

  useEffect(() => {
    if (paid || closed) return;
    const timer = window.setInterval(() => void refreshOrder(), 5000);
    return () => window.clearInterval(timer);
  }, [paid, closed, refreshOrder]);

  return (
    <PublicProductShell
      appearance={data.appearance}
      backUrl={data.back_url}
      backLabel={<Trans message="Back to bio" />}
    >
      {paid ? (
        <>
          <Card.Root className={cn('w-full', biolinkSurfaceCard)}>
            <Card.Content className="flex flex-col items-start gap-4 p-5 sm:p-6">
              <h1 className="text-xl font-semibold tracking-tight">
                <Trans message="Payment successful!" />
              </h1>
              <p className="text-sm text-[var(--biolink-muted-text)]">
                {order.product_title ?? data.product.title}
              </p>
              <Button
                ref={confirmationButtonRef}
                variant="outline"
                onClick={() => setConfirmationOpen(true)}
              >
                <Trans message="View confirmation" />
              </Button>
            </Card.Content>
          </Card.Root>
          <OrderConfirmationDialog
            data={data}
            order={order}
            open={confirmationOpen}
            finalFocus={confirmationButtonRef}
            onOpenChange={setConfirmationOpen}
          />
        </>
      ) : (
        <Card.Root className={cn('w-full', biolinkSurfaceCard)}>
          <div className="border-b border-[var(--biolink-border)] bg-[color-mix(in_srgb,var(--biolink-accent,var(--color-primary))_12%,transparent)] px-5 py-5 sm:px-6">
            {closed ? (
              <div role="status">
                <h1 className="text-xl font-semibold tracking-tight">
                  {order.status === 'refunded' ? (
                    <Trans message="Payment refunded" />
                  ) : order.status === 'expired' || order.status === 'cancelled' ? (
                    <Trans message="Checkout cancelled" />
                  ) : (
                    <Trans message="Payment could not be completed" />
                  )}
                </h1>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-button bg-[color-mix(in_srgb,var(--biolink-accent,var(--color-primary))_12%,transparent)] text-[var(--biolink-accent,var(--color-primary))]">
                  <Spinner className="size-5" />
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <h1 className="text-xl font-semibold tracking-tight">
                    <Trans message="Awaiting payment confirmation" />
                  </h1>
                  <p className="text-sm text-[var(--biolink-muted-text)]">
                    <Trans message="You can check this page again for the latest payment status." />
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-5 p-5 sm:p-6">
            <OrderSummary order={order} product={data.product} />
            {closed ? (
              data.retry_url && order.status !== 'refunded' && (
                <Button
                  className={buttonAppearance.className}
                  style={buttonAppearance.style}
                  render={<a href={data.retry_url} />}
                >
                  <Trans message="Try checkout again" />
                </Button>
              )
            ) : (
              <PendingOrderState
                appearance={data.appearance}
                failed={refreshError}
                cancelFailed={cancelError}
                cancelling={cancelling}
                checkoutUrl={order.checkout_url}
                onCancel={order.cancel_endpoint ? () => void cancelCheckout() : undefined}
                onRetry={() => void refreshOrder()}
              />
            )}
          </div>
        </Card.Root>
      )}
    </PublicProductShell>
  );
}

function BuyerDetailsDialog({
  appearance,
  product,
  biolink,
  creator,
  open,
  submitting,
  name,
  email,
  phone,
  error,
  checkoutFailed,
  onOpenChange,
  onNameChange,
  onEmailChange,
  onPhoneChange,
  onSubmit,
}: {
  appearance?: BiolinkAppearanceConfig | null;
  product: PublicDigitalProduct;
  biolink: PublicBiolink;
  creator?: PublicCreator | null;
  open: boolean;
  submitting: boolean;
  name: string;
  email: string;
  phone: string;
  error?: 'name' | 'email' | 'phone';
  checkoutFailed: boolean;
  onOpenChange: (open: boolean) => void;
  onNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onSubmit: () => void;
}) {
  const buttonAppearance = resolveBiolinkButtonAppearance(appearance);
  const {trans} = useTrans();
  const TypeIcon = productTypeIcon(product.type);
  // Store identity for the payment moment: the buyer sees who takes the
  // card before handing over PII — never an anonymous checkout.
  const storeName =
    biolink.profile_config?.display_name || creator?.name || biolink.name;
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);

  // Validation errors are announced (Field.Error) but focus used to stay on
  // the submit button — move it to the offending field so keyboard and SR
  // buyers land where the fix happens.
  useEffect(() => {
    if (!open) return;
    if (error === 'name') {
      nameInputRef.current?.focus();
    } else if (error === 'email') {
      emailInputRef.current?.focus();
    } else if (error === 'phone') {
      phoneInputRef.current?.focus();
    }
  }, [error, open]);

  return (
    <Dialog.Root
      open={open}
      // Explicit: payment is a true modal — focus is trapped, page scroll is
      // locked, outside pointer interaction is disabled. Never weaken this
      // to 'trap-focus' or false: the page behind holds a live Buy button.
      modal
      onOpenChange={nextOpen => {
        if (!submitting || nextOpen) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content
          showCloseButton={false}
          className={cn(biolinkDialogSurfaceClassName, 'gap-4 p-4 sm:p-6')}
          style={resolveBiolinkPublicAppearanceStyle(appearance)}
          initialFocus={interaction =>
            interaction === 'touch' ||
            window.matchMedia?.('(pointer: coarse)').matches
              ? titleRef.current
              : nameInputRef.current
          }
        >
          <Dialog.CloseButton
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className={cn(
                  biolinkDialogCloseClassName,
                  'absolute inset-e-2 top-2 sm:inset-e-3 sm:top-3',
                )}
              />
            }
            disabled={submitting}
            aria-label={trans({message: 'Close dialog'})}
          >
            <XIcon aria-hidden="true" />
          </Dialog.CloseButton>
          <Dialog.Header className="gap-3.5">
            <Dialog.Title
              ref={titleRef}
              tabIndex={-1}
              className="pe-10 text-xl leading-tight font-semibold tracking-tight outline-none"
            >
              {product.payment_mode === 'free' ? (
                <Trans message="Get your free product" />
              ) : (
                <Trans message="Complete your purchase" />
              )}
            </Dialog.Title>
            <div className="min-w-0 rounded-card-sm bg-[var(--biolink-dialog-inset)] px-3">
              <div className="flex min-w-0 items-start gap-3 py-3">
                {product.cover?.url ? (
                  <img
                    src={product.cover.url}
                    alt=""
                    className="size-12 shrink-0 rounded-card-xs object-cover"
                  />
                ) : (
                  <TypeIcon
                    className="mt-0.5 size-5 shrink-0 text-[var(--biolink-muted-text)]"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 space-y-1">
                  <p className="text-sm leading-snug font-semibold [overflow-wrap:anywhere]">
                    {product.title}
                  </p>
                  <p className="text-xs leading-snug text-[var(--biolink-muted-text)] [overflow-wrap:anywhere]">
                    <Trans message="Sold by :store" values={{store: storeName}} />
                  </p>
                </div>
              </div>
              <dl className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-[var(--biolink-border)] py-2.5">
                <dt className="text-sm text-[var(--biolink-muted-text)]">
                  <Trans message="Total" />
                </dt>
                <dd className="ms-auto min-w-0 text-end text-lg leading-snug font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]">
                  {product.payment_mode === 'free' ? (
                    <Trans message="Free" />
                  ) : (
                    formatPrice(product.price_cents, product.currency)
                  )}
                </dd>
              </dl>
            </div>
            <Dialog.Description className="sr-only">
              <Trans message="Enter your contact details to complete checkout." />
            </Dialog.Description>
          </Dialog.Header>
          <form
            id="digital-product-buyer-details"
            className="flex flex-col gap-3"
            onSubmit={event => {
              event.preventDefault();
              onSubmit();
            }}
          >
            <Field.Root invalid={error === 'name' ? true : undefined}>
              <Field.Label>
                <Trans message="Name" />
              </Field.Label>
              <Input
                ref={nameInputRef}
                aria-invalid={error === 'name' ? true : undefined}
                aria-describedby={
                  error === 'name'
                    ? 'digital-product-buyer-name-error'
                    : undefined
                }
                className={biolinkFormFieldClassName}
                bindToHookForm={false}
                autoComplete="name"
                disabled={submitting}
                value={name}
                onChange={event => onNameChange(event.target.value)}
              />
              {error === 'name' && (
                <Field.Error id="digital-product-buyer-name-error">
                  <Trans message="Enter your name to continue." />
                </Field.Error>
              )}
            </Field.Root>
            <Field.Root invalid={error === 'email' ? true : undefined}>
              <Field.Label>
                <Trans message="Email" />
              </Field.Label>
              <Input
                ref={emailInputRef}
                aria-invalid={error === 'email' ? true : undefined}
                aria-describedby={
                  error === 'email'
                    ? 'digital-product-buyer-email-error'
                    : undefined
                }
                className={biolinkFormFieldClassName}
                bindToHookForm={false}
                type="email"
                autoComplete="email"
                disabled={submitting}
                value={email}
                onChange={event => onEmailChange(event.target.value)}
              />
              {error === 'email' && (
                <Field.Error id="digital-product-buyer-email-error">
                  {product.payment_mode === 'free' ? (
                    <Trans message="Enter a valid email to access your product." />
                  ) : (
                    <Trans message="Enter a valid email address to receive your receipt." />
                  )}
                </Field.Error>
              )}
            </Field.Root>
            <Field.Root invalid={error === 'phone' ? true : undefined}>
              <Field.Label><Trans message="Phone (optional)" /></Field.Label>
              <Input
                ref={phoneInputRef}
                className={biolinkFormFieldClassName}
                bindToHookForm={false}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                dir="ltr"
                placeholder="+251 9XX XXX XXX"
                maxLength={32}
                disabled={submitting}
                aria-invalid={error === 'phone' ? true : undefined}
                aria-describedby={error === 'phone' ? 'digital-product-buyer-phone-error' : undefined}
                value={phone}
                onChange={event => onPhoneChange(event.target.value)}
              />
              {error === 'phone' && (
                <Field.Error id="digital-product-buyer-phone-error">
                  <Trans message="Enter a valid phone number, including its country code." />
                </Field.Error>
              )}
            </Field.Root>
            {checkoutFailed && (
              <p role="alert" className="text-sm text-destructive">
                <Trans message="Could not start checkout. Please try again." />
              </p>
            )}
            {product.payment_mode === 'unavailable' && (
              <p role="alert" className="text-sm text-destructive">
                <Trans message="Checkout is temporarily unavailable." />
              </p>
            )}
          </form>
          <div className="flex shrink-0 flex-col gap-3">
            <Button
              form="digital-product-buyer-details"
              type="submit"
              variant="ghost"
              className={cn('min-h-11 w-full', buttonAppearance.className)}
              style={buttonAppearance.style}
              disabled={submitting || product.payment_mode === 'unavailable'}
            >
              {submitting && <Spinner />}
              <Trans
                message={
                  submitting
                    ? 'Starting checkout...'
                    : product.payment_mode === 'chapa'
                      ? 'Pay now'
                      : product.payment_mode === 'free'
                        ? 'Continue for free'
                        : 'Checkout unavailable'
                }
              />
            </Button>
            {product.payment_mode !== 'unavailable' && (
              <p className="text-xs leading-relaxed text-[var(--biolink-muted-text)]">
                {product.payment_mode === 'free' ? (
                  <Trans message="Use your checkout email to access this product in Purchases." />
                ) : (
                  <Trans message="Complete payment on the secure payment page. Receipt by email; refunds are decided by the creator." />
                )}
              </p>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function OrderConfirmationDialog({
  data,
  order,
  free = false,
  open,
  finalFocus,
  onOpenChange,
}: {
  data: DigitalProductPageData;
  order: DigitalProductOrder;
  free?: boolean;
  open: boolean;
  finalFocus: RefObject<HTMLButtonElement | null>;
  onOpenChange: (open: boolean) => void;
}) {
  const {trans} = useTrans();
  const buttonAppearance = resolveBiolinkButtonAppearance(data.appearance);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const isCourse = !!data.product.is_course;
  const store = data.biolink.profile_config?.display_name ||
    data.creator?.name || data.biolink.name;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange} modal>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content
          showCloseButton={false}
          initialFocus={titleRef}
          finalFocus={finalFocus}
          className={cn(biolinkDialogSurfaceClassName, 'gap-4 p-4 sm:gap-5 sm:p-6')}
          style={resolveBiolinkPublicAppearanceStyle(data.appearance)}
        >
          <Dialog.CloseButton
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className={cn(
                  biolinkDialogCloseClassName,
                  'absolute inset-e-2 top-2 sm:inset-e-3 sm:top-3',
                )}
              />
            }
            aria-label={trans({message: 'Close dialog'})}
          >
            <XIcon aria-hidden="true" />
          </Dialog.CloseButton>
          <Dialog.Header className="items-center gap-2 text-center">
            <CheckCircle2Icon className="mb-1 size-7 text-[var(--biolink-positive)]" aria-hidden="true" />
            <Dialog.Title
              ref={titleRef}
              tabIndex={-1}
              className="text-xl font-semibold tracking-tight outline-none sm:text-2xl"
            >
              {free ? (
                <Trans message="Free product claimed" />
              ) : (
                <Trans message="Payment successful!" />
              )}
            </Dialog.Title>
            <Dialog.Description className="text-[var(--biolink-muted-text)]">
              <Trans message="Sign in to Purchases with the email you used at checkout." />
            </Dialog.Description>
          </Dialog.Header>

          <OrderSummary order={order} product={data.product} paid={!free} free={free} store={store} />

          {!free && order.receipt_sent_at && order.buyer_email && (
            <p className="flex items-start gap-2 text-sm text-[var(--biolink-muted-text)] [overflow-wrap:anywhere]">
              <MailIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <Trans message="Receipt sent to :email." values={{email: order.buyer_email}} />
            </p>
          )}

          {!free && data.product.type !== 'telegram_access' && (!isCourse || !!order.downloads?.length) && (
            <DownloadList appearance={data.appearance} downloads={order.downloads ?? []} />
          )}

          <Link
            to={isCourse ? '/account/purchases?section=courses' : '/account/purchases?section=orders'}
            className={cn(
              buttonVariants({variant: 'ghost', size: 'lg'}),
              buttonAppearance.className,
              'min-h-11 w-full',
            )}
            style={buttonAppearance.style}
          >
            {isCourse ? <BookOpenIcon aria-hidden="true" /> : <ShoppingBagIcon aria-hidden="true" />}
            <Trans message="Open Purchases" />
          </Link>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function OrderSummary({
  order,
  product,
  paid = false,
  free = false,
  store,
}: {
  order: DigitalProductOrder;
  product: PublicDigitalProduct;
  paid?: boolean;
  free?: boolean;
  store?: string;
}) {
  const {trans} = useTrans();
  const amount = order.gross_amount_cents ?? (paid ? null : product.price_cents);

  return (
    <dl
      className={cn(
        'divide-y divide-[var(--biolink-border)] rounded-card',
        biolinkSurfaceEdgeClassName,
      )}
      aria-label={trans({message: 'Order summary'})}
    >
      <div className="space-y-1 px-3 py-3 sm:px-4">
        <dt className="text-xs text-[var(--biolink-muted-text)]">
          <Trans message="Product" />
        </dt>
        <dd className="text-base leading-snug font-semibold [overflow-wrap:anywhere]">
          {order.product_title ?? product.title}
        </dd>
      </div>
      {free ? (
        <OrderSummaryRow label={<Trans message="Total" />}>
          <Trans message="Free" />
        </OrderSummaryRow>
      ) : amount !== null && (
        <OrderSummaryRow label={paid ? <Trans message="Total paid" /> : <Trans message="Total" />}>
          {formatPrice(amount, order.currency ?? product.currency)}
        </OrderSummaryRow>
      )}
      <OrderSummaryRow label={<Trans message="Order reference" />}>
        <span className="font-mono text-xs">{order.id ?? order.uuid}</span>
      </OrderSummaryRow>
      {paid && order.payment_provider && (
        <OrderSummaryRow label={<Trans message="Payment method" />}>
          {order.payment_provider === 'chapa' ? 'Chapa' : 'Stripe'}
        </OrderSummaryRow>
      )}
      {paid && order.paid_at && (
        <OrderSummaryRow label={<Trans message="Paid" />}>
          <FormattedDate
            date={order.paid_at}
            options={{dateStyle: 'medium', timeStyle: 'short'}}
          />
        </OrderSummaryRow>
      )}
      {store && (
        <OrderSummaryRow label={<Trans message="Seller" />}>
          {store}
        </OrderSummaryRow>
      )}
    </dl>
  );
}

function OrderSummaryRow({label, children}: {label: ReactNode; children: ReactNode}) {
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-baseline gap-3 px-3 py-2.5 text-sm sm:px-4">
      <dt className="text-[var(--biolink-muted-text)]">{label}</dt>
      <dd className="min-w-0 text-end font-medium [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function PublicProductShell({
  appearance,
  backUrl,
  backLabel,
  wide = false,
  previewOnly = false,
  children,
}: {
  appearance?: BiolinkAppearanceConfig | null;
  backUrl?: string | null;
  backLabel: ReactNode;
  wide?: boolean;
  previewOnly?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!appearance?.fontConfig) return;
    // Painted fonts render at 400/500/600 in this UI (body, titles, prices)
    // — load every weight the page computes so Oswald never falls back to
    // synthesized bold in its condensed face.
    loadFonts([appearance.fontConfig], {
      id: 'digital-product-fonts',
      weights: [400, 500, 600, 700],
    });
  }, [appearance?.fontConfig]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="relative isolate min-h-screen px-4 py-5 text-[var(--biolink-text)] sm:px-6 sm:py-10"
        style={resolveBiolinkPublicAppearanceStyle(appearance)}
      >
        <Background appearance={appearance ?? null} className="inset-0 -z-10" />
        <main
          className={cn(
            'relative mx-auto flex w-full flex-col gap-4',
            wide ? 'max-w-6xl' : 'max-w-xl',
          )}
        >
          {!previewOnly && <BackToBio backUrl={backUrl}>
            {backLabel}
          </BackToBio>}
          {children}
          <ProductBranding appearance={appearance} previewOnly={previewOnly} />
        </main>
      </div>
    </MotionConfig>
  );
}

function ProductBranding({
  appearance,
  previewOnly = false,
}: {
  appearance?: BiolinkAppearanceConfig | null;
  previewOnly?: boolean;
}) {
  const settings = useSettings();
  if (!settings?.branding) return null;
  return <ProductBrandingLogo appearance={appearance} previewOnly={previewOnly} settings={settings} />;
}

function ProductBrandingLogo({appearance, previewOnly, settings}: {
  appearance?: BiolinkAppearanceConfig | null;
  previewOnly: boolean;
  settings: NonNullable<ReturnType<typeof useSettings>>;
}) {
  const {trans} = useTrans();
  const isDarkMode = useIsDarkMode();
  const {branding, biolink} = settings;
  const useLightLogo = shouldUseLightBiolinkLogo(appearance, isDarkMode);
  const src =
    biolink?.branding_img ||
    (useLightLogo
      ? branding.logo_light_mobile || branding.logo_light
      : branding.logo_dark_mobile || branding.logo_dark);

  if (!src || appearance?.hideBranding) {
    return null;
  }

  if (previewOnly) return <div className="flex justify-center pt-2 pb-1"><img className="h-4.5 w-auto" src={brandingLogoUrl(src)} alt={branding.site_name} /></div>;

  return (
    <div className="flex justify-center pt-2 pb-1">
      <Link
        to="/"
        aria-label={branding.site_name}
        className="inline-flex items-center justify-center gap-1.5"
      >
        <img
          className="h-4.5 w-auto"
          src={brandingLogoUrl(src)}
          alt={trans(message(':site logo', {values: {site: branding.site_name}}))}
        />
      </Link>
    </div>
  );
}

function BackToBio({
  backUrl,
  children,
}: {
  backUrl?: string | null;
  children: ReactNode;
}) {
  if (backUrl) {
    return (
      <a className={biolinkBackLinkClassName} href={backUrl}>
        <ArrowLeftIcon className="size-4" />
        {children}
      </a>
    );
  }

  return (
    <button
      className={biolinkBackLinkClassName}
      type="button"
      onClick={() => window.history.back()}
    >
      <ArrowLeftIcon className="size-4" />
      {children}
    </button>
  );
}

function PendingOrderState({
  appearance,
  failed,
  cancelFailed,
  cancelling,
  checkoutUrl,
  onCancel,
  onRetry,
}: {
  appearance?: BiolinkAppearanceConfig | null;
  failed: boolean;
  cancelFailed: boolean;
  cancelling: boolean;
  checkoutUrl?: string | null;
  onCancel?: () => void;
  onRetry: () => void;
}) {
  const buttonAppearance = resolveBiolinkButtonAppearance(appearance);

  return (
    <div className="flex flex-col gap-3">
      {failed && (
        <p role="alert" className="text-sm">
          <Trans message="We could not refresh your payment status." />
        </p>
      )}
      {cancelFailed && (
        <p role="alert" className="text-sm">
          <Trans message="Could not confirm cancellation. Check your payment status before trying again." />
        </p>
      )}
      {checkoutUrl?.startsWith('https://') && !cancelling && !cancelFailed && (
        <Button
          className={buttonAppearance.className}
          style={buttonAppearance.style}
          render={<a href={checkoutUrl} />}
        >
          <Trans message="Continue payment" />
        </Button>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={cancelling} onClick={onRetry}>
          <RefreshCwIcon aria-hidden="true" />
          <Trans message="Refresh status" />
        </Button>
        {onCancel && (
          <Button variant="ghost" disabled={cancelling} onClick={onCancel}>
            {cancelling ? <Trans message="Cancelling checkout..." /> : <Trans message="Cancel checkout" />}
          </Button>
        )}
      </div>
    </div>
  );
}

function DownloadList({
  appearance,
  downloads,
}: {
  appearance?: BiolinkAppearanceConfig | null;
  downloads: DigitalProductDownload[];
}) {
  const buttonAppearance = resolveBiolinkButtonAppearance(appearance);
  const {trans} = useTrans();

  if (!downloads.length) {
    return (
      <Alert
        variant="warning"
        fillStyle="subtleFill"
        className="border-[var(--biolink-border,var(--color-border))]!"
      >
        <FileIcon className="text-[var(--biolink-muted-text,var(--color-muted-foreground))]!" />
        <Alert.Title>
          <Trans message="Your files are being prepared" />
        </Alert.Title>
        <Alert.Description className="text-[var(--biolink-muted-text,var(--color-muted-foreground))]!">
          <Trans message="Please refresh this page in a moment." />
        </Alert.Description>
      </Alert>
    );
  }

  return (
    <section aria-labelledby="digital-product-downloads">
      <div className="mb-3 flex items-center gap-2">
        <DownloadIcon className="size-4 text-[var(--biolink-text)]" />
        <h2 id="digital-product-downloads" className="text-sm font-medium">
          <Trans message="Your downloads" />
        </h2>
      </div>
      <div
        className={cn(
          'divide-y divide-[var(--biolink-border)] rounded-card',
          biolinkSurfaceEdgeClassName,
        )}
      >
        {downloads.map(download => (
          <div
            key={download.id}
            className="flex items-center gap-3 px-4 py-3 first:rounded-t-card last:rounded-b-card"
          >
            <FileDownIcon className="size-4 shrink-0 text-[var(--biolink-muted-text)]" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">
                {download.name}
              </span>
              {typeof download.remaining_downloads === 'number' && (
                <span className="text-xs text-[var(--biolink-muted-text)]">
                  <Trans
                    message=":count left"
                    values={{count: download.remaining_downloads}}
                  />
                </span>
              )}
            </span>
            <Button
              className={buttonAppearance.className}
              size="sm"
              style={buttonAppearance.style}
              variant="ghost"
              render={<a href={download.url} aria-label={trans({message: 'Download :name', values: {name: download.name}})} />}
            >
              <DownloadIcon />
              <Trans message="Download" />
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}

type CurriculumLesson = {
  id: number;
  title: string;
  duration_seconds?: number | null;
};
export type CurriculumChapter = {
  id: number;
  title: string;
  lessons: CurriculumLesson[];
};

function DurationLabel({totalSeconds}: {totalSeconds: number}) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);
  if (hours > 0) {
    return (
      <Trans
        message=":hours hr :minutes min"
        values={{
          hours,
          minutes: String(minutes).padStart(2, '0'),
        }}
      />
    );
  }
  return <Trans message=":minutes min" values={{minutes}} />;
}

type CurriculumStatus = 'error' | 'loading' | 'ready';

function CourseCurriculum({
  courseId,
  appearance,
}: {
  courseId: number;
  appearance?: BiolinkAppearanceConfig | null;
}) {
  const [curriculum, setCurriculum] = useState<null | {
    chapters: CurriculumChapter[];
  }>(null);
  const [status, setStatus] = useState<CurriculumStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    setCurriculum(null);
    void (async () => {
      try {
        const {data: payload} = await apiClient.get(
          `/api/v1/public/courses/${courseId}/curriculum`,
        );
        if (!active) return;
        setCurriculum(payload.data ?? payload);
        setStatus('ready');
      } catch {
        // The tab stays registered whatever happens, so a failed fetch has to
        // render a way out instead of a panel with nothing in it.
        if (active) setStatus('error');
      }
    })();
    return () => {
      active = false;
    };
  }, [courseId, attempt]);

  const chapters = curriculum?.chapters ?? [];

  if (status === 'loading') {
    return (
      <CurriculumCard>
        <div
          role="status"
          className="flex items-center gap-2 text-sm text-[var(--biolink-muted-text)]"
        >
          <Spinner aria-hidden="true" />
          <Trans message="Loading the course curriculum..." />
        </div>
      </CurriculumCard>
    );
  }

  if (status === 'error') {
    const buttonAppearance = resolveBiolinkButtonAppearance(appearance);
    return (
      <CurriculumCard>
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-sm text-[var(--biolink-text)]">
            <Trans message="We could not load the course curriculum." />
          </p>
          <Button
            variant="ghost"
            className={buttonAppearance.className}
            style={buttonAppearance.style}
            onClick={() => setAttempt(current => current + 1)}
          >
            <RefreshCwIcon />
            <Trans message="Try again" />
          </Button>
        </div>
      </CurriculumCard>
    );
  }

  return <CurriculumContent key={courseId} chapters={chapters} />;
}

function CurriculumContent({chapters}: {chapters: CurriculumChapter[]}) {
  if (!chapters.length) {
    return (
      <CurriculumCard>
        <p className="text-sm text-[var(--biolink-muted-text)]">
          <Trans message="No chapters have been published yet." />
        </p>
      </CurriculumCard>
    );
  }

  const lessons = chapters.flatMap(chapter => chapter.lessons);
  return (
    <CurriculumCard duration={completeDuration(lessons)}>
      <Accordion.Root
        defaultValue={[String(chapters[0].id)]}
        className={biolinkAccordionRoot}
      >
        {chapters.map(chapter => {
          const duration = completeDuration(chapter.lessons);

          return (
            <Accordion.Item
              key={chapter.id}
              value={String(chapter.id)}
              className={biolinkAccordionItem}
            >
              <Accordion.Trigger className={biolinkAccordionTrigger}>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                  <span className="min-w-0 text-inherit [overflow-wrap:anywhere]">
                    {chapter.title}
                  </span>
                  <span className="shrink-0 text-xs font-normal text-[var(--biolink-muted-text)]">
                    <Trans
                      message="[one :count lesson|other :count lessons]"
                      values={{count: chapter.lessons.length}}
                    />
                    {duration > 0 && (
                      <>
                        {' · '}
                        <DurationLabel totalSeconds={duration} />
                      </>
                    )}
                  </span>
                </span>
              </Accordion.Trigger>
              <Accordion.Content className={biolinkAccordionContent}>
                {chapter.lessons.length > 0 ? (
                  <ul className="flex min-w-0 flex-col divide-y divide-[var(--biolink-border)]">
                    {chapter.lessons.map(lesson => (
                      <li
                        key={lesson.id}
                        className="flex min-w-0 items-start justify-between gap-3 py-2 text-sm text-[var(--biolink-muted-text)] first:pt-0 last:pb-0"
                      >
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          {lesson.title}
                        </span>
                        {(lesson.duration_seconds ?? 0) > 0 && (
                          <span className="shrink-0 text-xs tabular-nums">
                            <DurationLabel totalSeconds={lesson.duration_seconds!} />
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[var(--biolink-muted-text)]">
                    <Trans message="No published lessons yet." />
                  </p>
                )}
              </Accordion.Content>
            </Accordion.Item>
          );
        })}
      </Accordion.Root>
    </CurriculumCard>
  );
}

function completeDuration(lessons: CurriculumLesson[]) {
  // A partially timed curriculum must not imply a total running time.
  if (lessons.some(lesson => (lesson.duration_seconds ?? 0) <= 0)) return 0;
  return lessons.reduce((sum, lesson) => sum + (lesson.duration_seconds ?? 0), 0);
}

function CurriculumCard({
  children,
  duration = 0,
}: {
  children: ReactNode;
  duration?: number;
}) {
  return (
    <Card.Root className={biolinkSurfaceCard}>
      <Card.Content className="flex min-w-0 flex-col gap-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className={biolinkSectionTitle}>
            <Trans message="Course curriculum" />
          </h2>
          {duration > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--biolink-muted-text)]">
              <ClockIcon className="size-3.5" aria-hidden="true" />
              <DurationLabel totalSeconds={duration} />
            </span>
          )}
        </div>
        {children}
      </Card.Content>
    </Card.Root>
  );
}
