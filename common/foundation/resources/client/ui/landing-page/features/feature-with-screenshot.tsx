import {
  ConfigIcon,
  ConfigIconWithBg,
} from '@common/ui/landing-page/config-icon';
import {LandingPageImageConfig} from '@common/ui/landing-page/landing-page-config';
import {CreatorStorefrontPreview} from '@common/ui/landing-page/hero/creator-storefront-preview';
import {CreatorProcessArtwork} from '@common/ui/landing-page/features/creator-process-artwork';
import {Trans} from '@ui/i18n/trans';
import {IconTree} from '@ui/icons/create-svg-icon';
import {getAssetUrl} from '@ui/utils/urls/get-asset-url';
import {cn} from '@ui/utils/cn';
import clsx from 'clsx';

export type FeatureWithScreenshotConfig = {
  name: 'feature-with-screenshot';
  presentation?: 'creator';
  centeredLayout?: boolean;
  title: string;
  badge: string;
  description: string;
  image?: LandingPageImageConfig;
  mobileImage?: LandingPageImageConfig;
  imageAlt?: string;
  mobileImageAlt?: string;
  mediaVariant?: 'standard' | 'browser' | 'checkout' | 'showcase';
  productImage?: LandingPageImageConfig;
  salesImage?: LandingPageImageConfig;
  imageSize?: 'xs' | 'sm' | 'lg' | 'md';
  alignLeft?: boolean;
  imagePanel?: boolean;
  inPanel?: boolean;
  forceDarkMode?: boolean;
  wrapIconsInBg?: boolean;
  features: {
    title: string;
    description: string;
    icon?: string | IconTree[];
  }[];
};

type Props = {
  config: FeatureWithScreenshotConfig;
  showcase?: boolean;
};
export function FeatureWithScreenshot({config, showcase}: Props) {
  const creator = config.presentation === 'creator';
  const storefront = creator && config.mediaVariant !== 'checkout';
  const BadgeTag = creator ? 'p' : 'h2';
  const TitleTag = creator ? 'h2' : 'p';
  const isSmallPanel = config.inPanel && config.imageSize !== 'lg';
  const isLargePanel = config.inPanel && !isSmallPanel;

  const panelClassName =
    'overflow-hidden border border-border/80 bg-muted/40 dark:bg-card py-20 sm:rounded-3xl sm:py-24 lg:py-24 isolate';

  if (showcase && creator) {
    return <CreatorShowcaseFeature config={config} />;
  }

  if (storefront && config.centeredLayout && config.image?.src) {
    return <CenteredStorefrontFeature config={config} />;
  }

  return (
    <div
      className={cn(
        'overflow-hidden',
        creator ? 'py-16 sm:py-20 lg:py-24' : 'py-24 sm:py-32',
        config.forceDarkMode && 'dark',
        creator && config.mediaVariant === 'checkout' && 'bg-background text-foreground',
        !config.inPanel && 'bg',
      )}
    >
      <section
        className={cn(isLargePanel && panelClassName, isLargePanel && 'mx-2')}
      >
        <div className={cn("mx-auto max-w-7xl px-6 lg:px-8", creator && "px-5 sm:px-6")}>
          <div
            className={cn(
              'relative',
              isSmallPanel && panelClassName,
              isSmallPanel && 'px-6 sm:px-10 xl:px-24',
            )}
          >
            <div className={cn(
              'mx-auto grid max-w-2xl grid-cols-1 gap-x-8 gap-y-16 sm:gap-y-20 lg:mx-0 lg:max-w-none lg:grid-cols-2',
              creator && 'items-center gap-y-10 sm:gap-y-12 lg:gap-x-12',
              storefront && 'lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)]',
            )}>
              <div
                className={cn(
                  config.alignLeft
                    ? 'lg:ml-auto lg:pt-4 lg:pl-4'
                    : 'lg:pt-4 lg:pr-8',
                  creator && 'min-w-0 lg:pt-0 lg:px-0',
                )}
              >
                <div className="lg:max-w-lg">
                  {config.badge ? (
                    <BadgeTag className={cn("text-base/7 font-semibold text-primary", creator && "text-sm")}>
                      <Trans message={config.badge} />
                    </BadgeTag>
                  ) : null}
                  {config.title ? (
                    <TitleTag className={cn("mt-2 text-4xl font-semibold tracking-tight text-pretty text-foreground sm:text-5xl", creator && "mt-3 text-3xl font-semibold text-balance leading-[1.12] sm:text-4xl lg:text-5xl")}>
                      <Trans message={config.title} />
                    </TitleTag>
                  ) : null}
                  {config.description ? (
                    <p className={cn("mt-6 text-lg/8 text-muted-foreground", creator && "mt-4 text-base/7 sm:text-lg/8")}>
                      <Trans message={config.description} />
                    </p>
                  ) : null}
                  <div className={cn("mt-10 max-w-xl space-y-8 text-base/7 text-muted-foreground lg:max-w-none", creator && "mt-8 space-y-5")}>
                    {config.features?.map(feature => (
                      <div
                        key={feature.title}
                        className={cn("flex items-start gap-x-4.5", creator && "gap-x-3")}
                      >
                        {feature.icon ? (
                          creator ? (
                            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-card-xs bg-primary/10 text-primary">
                              <ConfigIcon icon={feature.icon} className="size-5" />
                            </span>
                          ) : config.wrapIconsInBg ? (
                            <ConfigIconWithBg icon={feature.icon} />
                          ) : (
                            <ConfigIcon
                              icon={feature.icon}
                              className="mt-1 size-5 text-primary"
                            />
                          )
                        ) : null}
                        <div className="min-w-0">
                          <div className={cn("font-semibold text-foreground", creator && "text-base/6")}>
                            <Trans message={feature.title} />
                          </div>{' '}
                          <div className={creator ? 'mt-1 text-sm/6 sm:text-base/7' : undefined}>
                            <Trans message={feature.description} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {config.image ? (
                <div
                  className={cn(
                    config.alignLeft && (creator ? 'lg:-order-1' : '-order-1 flex items-start justify-end'),
                    creator && 'min-w-0',
                  )}
                >
                  {storefront ? (
                    <StorefrontArtwork config={config} />
                  ) : creator && config.mediaVariant === 'checkout' ? (
                    <CreatorScreenshotFrame config={config} />
                  ) : config.imagePanel ? (
                    <ScreenshotPanel config={config} />
                  ) : (
                    <img
                      alt={config.imageAlt ?? ''}
                      src={getAssetUrl(config.image.src)}
                      width={config.image.width}
                      height={config.image.height}
                      loading="lazy"
                      decoding="async"
                      className={cn(
                        creator ? 'block h-auto w-full max-w-full rounded-2xl border shadow-lg' : 'max-w-none rounded-xl border shadow-xl md:-ml-4 lg:ml-0',
                        !creator && getImageWidth(config),
                      )}
                    />
                  )}
                </div>
              ) : null}
            </div>
            {!creator && <Gradient />}
          </div>
        </div>
      </section>
    </div>
  );
}

function CreatorShowcaseFeature({config}: Props) {
  const checkout = config.mediaVariant === 'checkout';
  const stockStorefront = !checkout && !config.mobileImage?.src && config.image?.src === 'images/landing/creator-storefront.svg';
  return (
    <section className={cn(checkout ? 'creator-showcase-checkout' : 'dark creator-showcase-storefront', config.forceDarkMode && 'dark')}>
      <div className="creator-showcase-heading">
        {config.badge ? <p className="creator-showcase-eyebrow"><Trans message={config.badge} /></p> : null}
        <h2><Trans message={config.title} /></h2>
        {config.description ? <p><Trans message={config.description} /></p> : null}
      </div>
      <div className="creator-showcase-storefront-frame">
        {stockStorefront ? <div className="light"><CreatorStorefrontPreview variant="grid" /></div>
          : checkout && config.image?.src === 'images/landing/creator-checkout.svg' ? <CreatorProcessArtwork variant="checkout" />
          : <StorefrontArtwork config={config} wide />}
      </div>
      {config.features?.length ? <div className="creator-showcase-feature-list">
        {config.features.map(feature => <div key={feature.title}>
          <h3><Trans message={feature.title} /></h3>
          <p><Trans message={feature.description} /></p>
        </div>)}
      </div> : null}
    </section>
  );
}

function CenteredStorefrontFeature({config}: Props) {
  return (
    <section className={cn('overflow-hidden bg-muted/30 py-16 text-foreground sm:py-20 lg:py-24', config.forceDarkMode && 'dark')}>
      <div className="mx-auto max-w-5xl px-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          {config.badge ? <p className="text-sm font-semibold text-primary"><Trans message={config.badge} /></p> : null}
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl"><Trans message={config.title} /></h2>
          {config.description ? <p className="mt-4 text-base/7 text-muted-foreground sm:text-lg/8"><Trans message={config.description} /></p> : null}
        </div>
        <div className="mt-10 sm:mt-12">
          <StorefrontArtwork config={config} wide />
        </div>
        {config.features?.length ? (
          <div className="mt-10 grid gap-5 sm:grid-cols-3 sm:gap-6 lg:mt-12">
            {config.features.map(feature => (
              <div key={feature.title} className="border-t border-border pt-4">
                {feature.icon ? <ConfigIcon icon={feature.icon} className="mb-3 size-5 text-primary" /> : null}
                <h3 className="font-semibold"><Trans message={feature.title} /></h3>
                <p className="mt-1 text-sm/6 text-muted-foreground sm:text-base/7"><Trans message={feature.description} /></p>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

// Uploaded mockups already contain their own device and card edges.
function StorefrontArtwork({config, wide}: Props & {wide?: boolean}) {
  if (!config.image?.src) return null;
  const showcase = config.mediaVariant === 'showcase';
  const product = showcase ? config.productImage : undefined;
  const sales = showcase ? config.salesImage : undefined;
  const mobile = config.mediaVariant === 'browser' ? config.mobileImage : undefined;
  const hasCards = Boolean(product?.src || sales?.src);

  return (
    <div
      data-slot="creator-storefront-artwork"
      data-artwork-layout={hasCards || mobile?.src ? 'cards' : 'single'}
      className={cn('relative isolate mx-auto w-full', wide ? 'max-w-4xl' : 'max-w-2xl')}
    >
      <div
        aria-hidden="true"
        data-artwork-glow
        className="pointer-events-none absolute inset-[12%_8%] -z-10 rounded-full bg-primary/15 blur-3xl dark:bg-primary/20"
      />
      <div className={cn('relative', hasCards && 'mx-auto w-[46%]')}>
        <img
          src={getAssetUrl(config.image.src)}
          alt={config.imageAlt ?? ''}
          width={config.image.width}
          height={config.image.height}
          loading="lazy"
          decoding="async"
          className="block h-auto w-full object-contain"
        />
      </div>
      {product?.src ? (
        <img
          src={getAssetUrl(product.src)}
          alt="Example storefront product"
          width={product.width}
          height={product.height}
          loading="lazy"
          decoding="async"
          className="absolute top-[36%] left-0 h-auto w-[34%] object-contain"
        />
      ) : null}
      {sales?.src ? (
        <img
          src={getAssetUrl(sales.src)}
          alt="Illustrative sales dashboard, sample data"
          width={sales.width}
          height={sales.height}
          loading="lazy"
          decoding="async"
          className="absolute top-[48%] right-0 h-auto w-[34%] object-contain"
        />
      ) : null}
      {mobile?.src ? (
        <img
          src={getAssetUrl(mobile.src)}
          alt={config.mobileImageAlt ?? ''}
          width={mobile.width}
          height={mobile.height}
          loading="lazy"
          decoding="async"
          className="absolute right-0 bottom-0 h-auto w-[30%] object-contain"
        />
      ) : null}
      {sales?.src ? (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          <Trans message="Example storefront and illustrative sales data" />
        </p>
      ) : null}
    </div>
  );
}

function CreatorScreenshotFrame({config}: Props) {
  if (!config.image) return null;

  return (
    <div
      data-slot="creator-screenshot-frame"
      className="relative mx-auto w-full max-w-2xl"
    >
      <img
        alt={config.imageAlt ?? ''}
        src={getAssetUrl(config.image.src)}
        width={config.image.width}
        height={config.image.height}
        loading="lazy"
        decoding="async"
        className="block h-auto w-full object-contain"
      />
    </div>
  );
}

type ScreenshotPanelProps = {
  config: FeatureWithScreenshotConfig;
};
function ScreenshotPanel({config}: ScreenshotPanelProps) {
  if (!config.image) {
    return null;
  }
  return (
    <div className="sm:px-6 lg:px-0">
      <div
        className={clsx(
          'relative isolate overflow-hidden bg-primary px-6 pt-8 sm:mx-auto sm:max-w-2xl sm:rounded-3xl sm:pt-16 lg:mx-0 lg:max-w-none',
          config.alignLeft ? 'sm:pr-16 sm:pl-0' : 'sm:pr-0 sm:pl-16',
        )}
      >
        <div
          aria-hidden="true"
          className={clsx(
            'absolute -inset-y-px -left-3 -z-10 w-full origin-bottom-left bg-primary/25 opacity-20 ring-1 ring-white ring-inset',
            config.alignLeft ? 'skew-x-30' : 'skew-x-[-30deg]',
          )}
        />
        <div className="mx-auto max-w-2xl sm:mx-0 sm:max-w-none">
          <img
            alt="Product screenshot"
            src={getAssetUrl(config.image.src)}
            width={config.image.width}
            height={config.image.height}
            className={clsx(
              '-mb-12 max-w-none bg-background ring-1 ring-white/10',
              getImageWidth(config),
              config.alignLeft ? 'rounded-tr-xl' : 'rounded-tl-xl',
            )}
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 ring-1 ring-black/10 ring-inset sm:rounded-3xl"
        />
      </div>
    </div>
  );
}

function Gradient() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-12 -z-10 -translate-y-1/2 transform-gpu opacity-60 blur-3xl lg:top-auto lg:-bottom-48 lg:translate-y-0 lg:transform-gpu dark:opacity-100"
    >
      <div className="aspect-1155/678 w-288.75 rounded-[42%_58%_46%_54%] bg-linear-to-tr from-primary/25 to-primary opacity-30" />
    </div>
  );
}

function getImageWidth(config: Props['config']) {
  if (config.imagePanel) {
    switch (config.imageSize) {
      case 'xs':
        return 'w-135';
      case 'sm':
        return 'w-160';
      case 'lg':
        return 'w-228';
      default:
        return 'w-192';
    }
  }

  switch (config.imageSize) {
    case 'xs':
      return 'w-135 sm:w-160';
    case 'sm':
      return 'w-160 sm:w-192';
    case 'lg':
      return 'w-228 sm:w-264';
    default:
      return 'w-192 sm:w-228 ';
  }
}
