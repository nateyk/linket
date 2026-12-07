import {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {brandingLogoUrl} from '@common/ui/navigation/navbar/branding-logo-url';
import {
  biolinkSurfaceEdgeClassName,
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
  GraduationCapIcon,
  LockKeyholeIcon,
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
  payment_status?: string;
  buyer_name?: string | null;
  buyer_email?: string | null;
  currency?: string;
  gross_amount_cents?: number;
  paid_at?: string | null;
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
}: {
  data: DigitalProductPageData;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [buyerDialogOpen, setBuyerDialogOpen] = useState(false);
  const [freeCheckoutComplete, setFreeCheckoutComplete] = useState(false);
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerError, setBuyerError] = useState<'name' | 'email' | 'phone'>();
  const checkoutInFlight = useRef(false);
  const [checkoutFailed, setCheckoutFailed] = useState(false);
  const [reviewsSummary, setReviewsSummary] = useState<ProductReviewsSummary>();
  const checkoutCancelled =
    new URLSearchParams(window.location.search).get('checkout') === 'cancelled';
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
          throw new Error('Free checkout response missing order id.');
        }
        setBuyerDialogOpen(false);
        setFreeCheckoutComplete(true);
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

  const audioSamples = (data.product.samples ?? []).filter(
    sample => sample.kind === 'audio' && sample.url,
  );
  const pdfSample = (data.product.samples ?? []).find(
    sample => sample.kind === 'pdf' && sample.url,
  );
  const reviewsEnabled = data.reviews_enabled !== false;
  const tabSections: ProductTabSection[] = [];

  // The overview card always renders: even with no description or learning
  // outcomes it carries the system FAQ (receipt, My Orders portal, formats,
  // guest checkout), which must stay reachable pre-purchase.
  tabSections.push({
    value: 'overview',
    label: <Trans message="Overview" />,
    content: <ProductOverview product={data.product} />,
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

  if (data.product.is_course && data.product.course_id) {
    tabSections.push({
      value: 'curriculum',
      label: <Trans message="Curriculum" />,
      content: (
        <CourseCurriculum
          courseId={data.product.course_id}
          appearance={data.appearance}
        />
      ),
    });
  }

  if (reviewsEnabled) {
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
              onSummary={setReviewsSummary}
            />
          </Card.Content>
        </Card.Root>
      ),
    });
  }

  return (
    <PublicProductShell
      appearance={data.appearance}
      backUrl={data.back_url}
      backLabel={<Trans message="Back to bio" />}
      wide
    >
      <div
        className="flex w-full flex-col gap-4 pb-24 sm:gap-5 lg:pb-0"
        // The buyer dialog is a true modal (Dialog.Root defaults to
        // modal, re-stated below): while it is open the page behind must
        // never be focusable or operable — belt-and-suspenders alongside
        // Base UI's own focus trap, so a keyboard/SR buyer cannot reach the
        // very Buy button the dialog sits on.
        inert={buyerDialogOpen || undefined}
      >
        {freeCheckoutComplete && (
          <section
            role="status"
            aria-live="polite"
            className={cn(
              'flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-card bg-[var(--biolink-surface-strong)] p-4 text-[var(--biolink-text)] [box-shadow:var(--biolink-surface-shadow,none)]',
              biolinkSurfaceEdgeClassName,
            )}
          >
            <div className="flex min-w-0 items-start gap-3">
              <CheckCircle2Icon
                className="mt-0.5 size-5 shrink-0 text-positive"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-base font-semibold">
                  <Trans message="Your free order is ready" />
                </p>
                <p className="text-sm text-[var(--biolink-muted-text)] break-words [overflow-wrap:anywhere]">
                  <Trans message="Use your checkout email in My Portal to access your product." />
                </p>
              </div>
            </div>
            <Link
              to="/myportal"
              className={cn(
                buttonVariants({variant: 'outline', size: 'lg'}),
                'min-h-11 shrink-0',
              )}
            >
              <Trans message="Open My Portal" />
            </Link>
          </section>
        )}
        <ProductSamplePlayer samples={audioSamples}>
        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-6">
          <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-1">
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
              ) : (
                <ProductGallery product={data.product} />
              )}
              <Card.Content className="flex min-w-0 flex-col gap-6 p-5 sm:p-7">
                <ProductSummary
                  product={data.product}
                  creator={data.creator}
                  biolink={data.biolink}
                  reviews={reviewsSummary}
                />
              </Card.Content>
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
              onBuy={() => setBuyerDialogOpen(true)}
              actionRef={buyActionRef}
            />
          </aside>

          <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-2">
            <ProductTabs
              sections={tabSections}
              appearance={data.appearance}
            />
          </div>
        </div>
        </ProductSamplePlayer>

        <div
          className={cn(
            'fixed inset-x-0 bottom-0 z-30 border-t border-[var(--biolink-border)] bg-[var(--biolink-surface-strong)] px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] [box-shadow:var(--biolink-surface-shadow,none)] transition-[transform,visibility] duration-150 ease-in-out motion-reduce:transition-none lg:hidden',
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
              className={cn('shrink-0', buttonAppearance.className)}
              style={buttonAppearance.style}
              size="lg"
              disabled={submitting || data.product.can_buy === false || freeCheckoutComplete}
              onClick={() => setBuyerDialogOpen(true)}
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
      </div>
      <BuyerDetailsDialog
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
      />
    </PublicProductShell>
  );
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
  const paid = isPaid(order);
  const closed = ['cancelled', 'expired', 'failed_verification', 'failed', 'refunded'].includes(order.status);
  const isCourse = !!data.product.is_course;
  const buttonAppearance = resolveBiolinkButtonAppearance(data.appearance);

  const refreshOrder = useCallback(async () => {
    if (cancelInFlight.current) return;
    const version = ++requestVersion.current;
    setRefreshError(false);

    if (!data.status_endpoint) {
      window.location.reload();
      return;
    }

    try {
      const {data: payload} = await apiClient.get(data.status_endpoint);
      const nextOrder = payload?.data?.order ?? payload?.order ?? payload?.data;
      if (version === requestVersion.current && nextOrder && typeof nextOrder === 'object') {
        setCancelError(false);
        setOrder(current => ({...current, ...nextOrder}));
      }
    } catch {
      if (version === requestVersion.current) setRefreshError(true);
    }
  }, [data.status_endpoint]);

  const cancelCheckout = async () => {
    if (cancelInFlight.current || !order.cancel_endpoint || !data.status_endpoint) return;
    const reference = new URL(data.status_endpoint, window.location.origin).searchParams.get('tx_ref');
    if (!reference) return;

    cancelInFlight.current = true;
    requestVersion.current++;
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
      <Card.Root className={cn('w-full', biolinkSurfaceCard)}>
        <div
          className={cn(
            'border-b border-[var(--biolink-border)] px-5 py-5 sm:px-6',
            paid
              ? 'bg-[var(--biolink-surface-strong)] px-6 py-8 sm:py-9'
              : 'bg-[color-mix(in_srgb,var(--biolink-accent,var(--color-primary))_12%,transparent)]',
          )}
        >
          {paid ? (
            <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 text-center">
              <span className="grid size-14 place-items-center rounded-button bg-positive/10 text-positive">
                <CheckCircle2Icon className="size-7" aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-1.5">
                <h1 className="text-2xl font-semibold tracking-tight">
                  <Trans message="Payment successful!" />
                </h1>
                <p className="text-sm leading-6 text-[var(--biolink-muted-text)]">
                  {isCourse ? (
                    <Trans message="Your course is ready. Access it in My Portal." />
                  ) : (
                    <Trans message="Your payment is confirmed. Your downloads are ready below." />
                  )}
                </p>
              </div>
            </div>
          ) : closed ? (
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
          {paid && order.buyer_email && (
            <p className="text-sm text-[var(--biolink-muted-text)]">
              <Trans
                message="A receipt will be sent to :email."
                values={{email: order.buyer_email}}
              />
            </p>
          )}

          <OrderSummary order={order} product={data.product} paid={paid} />

          {paid ? (
            <>
              {isCourse && (
                <p className="text-sm leading-6 text-[var(--biolink-muted-text)]">
                  <Trans message="Sign in with the email you used at checkout. The course is listed under My courses." />
                </p>
              )}
              {(!isCourse || (order.downloads?.length ?? 0) > 0) && (
                <DownloadList
                  appearance={data.appearance}
                  downloads={order.downloads ?? []}
                />
              )}
              <div className="flex flex-col gap-2 border-t border-[var(--biolink-border)] pt-5">
                <Button
                  className={cn('min-h-11 w-full', buttonAppearance.className)}
                  style={buttonAppearance.style}
                  render={<a href="/myportal" />}
                >
                  {isCourse ? <BookOpenIcon aria-hidden="true" /> : <ShoppingBagIcon aria-hidden="true" />}
                  <Trans message={isCourse ? 'Open My Portal' : 'View my purchases'} />
                </Button>
                {data.back_url && (
                  <Button
                    variant="outline"
                    className="min-h-11 w-full border-[var(--biolink-border)] bg-transparent text-[var(--biolink-text)]"
                    render={<a href={data.back_url} />}
                  >
                    <ArrowLeftIcon aria-hidden="true" />
                    <Trans message="Return to store" />
                  </Button>
                )}
              </div>
            </>
          ) : closed ? (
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
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const inputClassName = 'h-11 border-[var(--biolink-border)] bg-transparent text-[var(--biolink-text)] dark:bg-transparent focus-visible:outline-[var(--biolink-focus)]';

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

  // Initial focus belongs in the dialog, on the first field, the moment it
  // opens — a visible stop that also proves the modal trap engaged.
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      (nameInputRef.current ?? emailInputRef.current)?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open]);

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
          className="gap-4 bg-[var(--biolink-surface-solid)] text-[var(--biolink-text)] sm:max-w-md"
          style={resolveBiolinkPublicAppearanceStyle(appearance)}
        >
          <Dialog.CloseButton
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute inset-e-4 top-4 text-[var(--biolink-text)]"
              />
            }
            disabled={submitting}
            aria-label={trans({message: 'Close dialog'})}
          >
            <XIcon />
          </Dialog.CloseButton>
          <Dialog.Header className="gap-4">
            <Dialog.Title className="pe-11 text-lg font-semibold leading-6">
              {product.payment_mode === 'free' ? (
                <Trans message="Get your free product" />
              ) : (
                <Trans message="Complete your purchase" />
              )}
            </Dialog.Title>
            <div
              className={cn(
                'flex min-w-0 flex-wrap items-center gap-3 rounded-card-xs px-3 py-3',
                biolinkSurfaceEdgeClassName,
              )}
            >
              {product.cover?.url ? (
                <img
                  src={product.cover.url}
                  alt=""
                  className="size-10 shrink-0 rounded-card-xs object-cover"
                />
              ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-card-xs bg-[var(--biolink-surface-strong)] text-[var(--biolink-muted-text)] ring-1 ring-(color:--biolink-border)">
                  <TypeIcon className="size-5" aria-hidden="true" />
                </span>
              )}
              <div className="min-w-[8rem] flex-1">
                <p className="line-clamp-2 break-words text-sm font-medium">{product.title}</p>
                <p className="truncate text-xs font-medium text-[var(--biolink-muted-text)]">
                  <Trans message="Sold by :store" values={{store: storeName}} />
                </p>
              </div>
              <div className="ms-auto shrink-0 text-end">
                <p className="text-xs font-medium text-[var(--biolink-muted-text)]">
                  <Trans message="Total" />
                </p>
                <p className="text-sm font-semibold tabular-nums">
                  {product.payment_mode === 'free' ? (
                    <Trans message="Free" />
                  ) : (
                    formatPrice(product.price_cents, product.currency)
                  )}
                </p>
              </div>
            </div>
            <Dialog.Description className="sr-only">
              <Trans message="Enter your contact details to complete checkout." />
            </Dialog.Description>
          </Dialog.Header>
          <Dialog.Body>
            <form
              id="digital-product-buyer-details"
              className="flex flex-col gap-4 px-0.5 py-1"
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
                  className={inputClassName}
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
                  className={inputClassName}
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
                  className={inputClassName}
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
          </Dialog.Body>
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
            <p className="text-center text-xs leading-5 text-[var(--biolink-muted-text)]">
              {product.payment_mode === 'free' ? (
                <Trans message="Use your checkout email to access this product in My Portal." />
              ) : product.payment_mode === 'chapa' ? (
                <Trans message="Complete payment on the secure payment page. Receipt by email; refunds are decided by the creator." />
              ) : null}
            </p>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function OrderSummary({
  order,
  product,
  paid,
}: {
  order: DigitalProductOrder;
  product: PublicDigitalProduct;
  paid: boolean;
}) {
  const {trans} = useTrans();
  const total =
    typeof order.gross_amount_cents === 'number'
      ? formatPrice(
          order.gross_amount_cents,
          order.currency ?? product.currency,
        )
      : formatPrice(product.price_cents, product.currency);

  return (
    <section
      className={cn(
        'divide-y divide-[var(--biolink-border)] rounded-card',
        biolinkSurfaceEdgeClassName,
      )}
      aria-label={trans({message: 'Order summary'})}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
        <span className="text-[var(--biolink-muted-text)]">
          <Trans message="Product" />
        </span>
        <span className="text-end font-medium">
          {order.product_title ?? product.title}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
        <span className="text-[var(--biolink-muted-text)]">
          {paid ? <Trans message="Total paid" /> : <Trans message="Total" />}
        </span>
        <span className="font-medium">{total}</span>
      </div>
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
        <span className="text-[var(--biolink-muted-text)]">
          <Trans message="Order reference" />
        </span>
        <span
          className="max-w-48 truncate font-mono text-xs"
          title={order.id ?? order.uuid}
        >
          {shortReference(order.id ?? order.uuid)}
        </span>
      </div>
      {order.paid_at && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
          <span className="text-[var(--biolink-muted-text)]">
            <Trans message="Paid" />
          </span>
          <span>
            <FormattedDate
              date={order.paid_at}
              options={{dateStyle: 'medium', timeStyle: 'short'}}
            />
          </span>
        </div>
      )}
    </section>
  );
}

function PublicProductShell({
  appearance,
  backUrl,
  backLabel,
  wide = false,
  children,
}: {
  appearance?: BiolinkAppearanceConfig | null;
  backUrl?: string | null;
  backLabel: ReactNode;
  wide?: boolean;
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
            wide ? 'max-w-5xl' : 'max-w-xl',
          )}
        >
          <BackToBio backUrl={backUrl}>{backLabel}</BackToBio>
          {children}
          <ProductBranding appearance={appearance} />
        </main>
      </div>
    </MotionConfig>
  );
}

function ProductBranding({
  appearance,
}: {
  appearance?: BiolinkAppearanceConfig | null;
}) {
  const {branding, biolink} = useSettings();
  const {trans} = useTrans();
  const isDarkMode = useIsDarkMode();
  const useLightLogo = shouldUseLightBiolinkLogo(appearance, isDarkMode);
  const src =
    biolink?.branding_img ||
    (useLightLogo
      ? branding.logo_light_mobile || branding.logo_light
      : branding.logo_dark_mobile || branding.logo_dark);

  if (!src || appearance?.hideBranding) {
    return null;
  }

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
  const className = cn(
    'inline-flex h-9 w-fit items-center gap-2 self-start rounded-button bg-[var(--biolink-surface-strong)] px-3 text-sm font-medium text-[var(--biolink-text)] [box-shadow:var(--biolink-surface-shadow,none)] transition-colors hover:bg-[var(--biolink-surface)] focus-visible:outline-2 focus-visible:outline-offset-4',
    biolinkSurfaceEdgeClassName,
  );

  if (backUrl) {
    return (
      <a className={className} href={backUrl}>
        <ArrowLeftIcon className="size-4" />
        {children}
      </a>
    );
  }

  return (
    <button
      className={className}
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
type CurriculumChapter = {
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

  const buttonAppearance = resolveBiolinkButtonAppearance(appearance);
  const chapters = curriculum?.chapters ?? [];

  if (status === 'loading') {
    return (
      <CurriculumStateCard>
        <div className="flex flex-col items-center gap-3 rounded-card border border-dashed px-4 py-8 text-center">
          <Spinner className="size-5 text-[var(--biolink-muted-text)]" />
          <p className="text-sm text-[var(--biolink-muted-text)]">
            <Trans message="Loading the course curriculum..." />
          </p>
        </div>
      </CurriculumStateCard>
    );
  }

  if (status === 'error') {
    return (
      <CurriculumStateCard>
        <div className="flex flex-col items-center gap-1 rounded-card border border-dashed px-4 py-6 text-center">
          <p className="text-sm font-medium">
            <Trans message="We could not load the course curriculum." />
          </p>
          <p className="text-sm text-[var(--biolink-muted-text)]">
            <Trans message="It may still be publishing. Try again in a moment." />
          </p>
          <Button
            variant="ghost"
            className={cn('mt-3', buttonAppearance.className)}
            style={buttonAppearance.style}
            onClick={() => setAttempt(current => current + 1)}
          >
            <RefreshCwIcon />
            <Trans message="Try again" />
          </Button>
        </div>
      </CurriculumStateCard>
    );
  }

  if (!chapters.length) {
    return (
      <CurriculumStateCard>
        <p className="rounded-card border border-dashed px-4 py-6 text-center text-sm text-[var(--biolink-muted-text)]">
          <Trans message="No chapters have been published yet." />
        </p>
      </CurriculumStateCard>
    );
  }

  const lessonCount = chapters.reduce(
    (total, chapter) => total + chapter.lessons.length,
    0,
  );
  const timedLessonCount = chapters.reduce(
    (total, chapter) =>
      total +
      chapter.lessons.filter(lesson => (lesson.duration_seconds ?? 0) > 0)
        .length,
    0,
  );
  // Only surface a total when every lesson carries a real duration, so the
  // strip never understates a partially timed course.
  const hasFullDurations = lessonCount > 0 && timedLessonCount === lessonCount;
  const totalSeconds = chapters.reduce(
    (total, chapter) =>
      total +
      chapter.lessons.reduce(
        (sum, lesson) => sum + (lesson.duration_seconds ?? 0),
        0,
      ),
    0,
  );

  return (
    <Card.Root className={biolinkSurfaceCard}>
      <Card.Content className="flex min-w-0 flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className={biolinkSectionTitle}>
            <Trans message="Course curriculum" />
          </h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-[var(--biolink-muted-text)]">
            <span className="inline-flex items-center gap-1.5">
              <BookOpenIcon className="size-3.5" aria-hidden="true" />
              <Trans
                message="[one :count chapter|other :count chapters]"
                values={{count: chapters.length}}
              />
            </span>
            <span className="inline-flex items-center gap-1.5">
              <GraduationCapIcon className="size-3.5" aria-hidden="true" />
              <Trans
                message="[one :count lesson|other :count lessons]"
                values={{count: lessonCount}}
              />
            </span>
            {hasFullDurations && totalSeconds > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <ClockIcon className="size-3.5" aria-hidden="true" />
                <DurationLabel totalSeconds={totalSeconds} />
              </span>
            )}
          </div>
        </div>

        <Accordion.Root
          defaultValue={[String(chapters[0].id)]}
          className="flex flex-col gap-2"
        >
          {chapters.map((chapter, index) => {
            const chapterSeconds = chapter.lessons.reduce(
              (sum, lesson) => sum + (lesson.duration_seconds ?? 0),
              0,
            );
            const chapterIsTimed =
              chapter.lessons.length > 0 &&
              chapter.lessons.every(
                lesson => (lesson.duration_seconds ?? 0) > 0,
              );

            return (
              <Accordion.Item
                key={chapter.id}
                value={String(chapter.id)}
                className={cn(
                  'rounded-card bg-[var(--biolink-surface)]',
                  biolinkSurfaceEdgeClassName,
                )}
              >
                <Accordion.Trigger>
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="grid size-7 shrink-0 place-items-center rounded-card-xs bg-[var(--biolink-surface-strong)] text-xs font-semibold text-[var(--biolink-text)] tabular-nums ring-1 ring-(color:--biolink-border)">
                      {index + 1}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-start sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                      <span className="truncate text-sm font-medium text-[var(--biolink-text)]">
                        {chapter.title}
                      </span>
                      <span className="shrink-0 text-xs font-normal text-[var(--biolink-muted-text)]">
                        <Trans
                          message="[one :count lesson|other :count lessons]"
                          values={{count: chapter.lessons.length}}
                        />
                        {chapterIsTimed && (
                          <>
                            {' · '}
                            <DurationLabel totalSeconds={chapterSeconds} />
                          </>
                        )}
                      </span>
                    </span>
                  </span>
                </Accordion.Trigger>
                <Accordion.Content className="px-3 pb-3.5">
                  {chapter.lessons.length > 0 ? (
                    <ul className="flex flex-col">
                      {chapter.lessons.map(lesson => (
                        <li
                          key={lesson.id}
                          className="flex items-center gap-2 border-t border-[var(--biolink-border)] py-2 text-sm"
                        >
                          <GraduationCapIcon
                            className="size-4 shrink-0 text-[var(--biolink-muted-text)]"
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1 truncate text-[var(--biolink-text)]">
                            {lesson.title}
                          </span>
                          {(lesson.duration_seconds ?? 0) > 0 && (
                            <span className="shrink-0 text-xs text-[var(--biolink-muted-text)] tabular-nums">
                              <DurationLabel
                                totalSeconds={lesson.duration_seconds!}
                              />
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="border-t border-[var(--biolink-border)] py-3 text-sm text-[var(--biolink-muted-text)]">
                      <Trans message="No published lessons yet." />
                    </p>
                  )}
                </Accordion.Content>
              </Accordion.Item>
            );
          })}
        </Accordion.Root>
      </Card.Content>
    </Card.Root>
  );
}

function CurriculumStateCard({children}: {children: ReactNode}) {
  return (
    <Card.Root className={biolinkSurfaceCard}>
      <Card.Content className="flex min-w-0 flex-col gap-4 p-5 sm:p-6">
        <h2 className={biolinkSectionTitle}>
          <Trans message="Course curriculum" />
        </h2>
        {children}
      </Card.Content>
    </Card.Root>
  );
}

function isPaid(order: DigitalProductOrder) {
  return ['paid', 'fulfilled', 'completed'].includes(order.status) || order.payment_status === 'paid';
}

function shortReference(reference: string) {
  return reference.length > 16 ? `#${reference.slice(0, 8)}` : `#${reference}`;
}
