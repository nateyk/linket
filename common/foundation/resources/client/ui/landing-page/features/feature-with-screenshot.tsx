import {
  ConfigIcon,
  ConfigIconWithBg,
} from '@common/ui/landing-page/config-icon';
import {LandingPageImageConfig} from '@common/ui/landing-page/landing-page-config';
import {Trans} from '@ui/i18n/trans';
import {IconTree} from '@ui/icons/create-svg-icon';
import {cn} from '@ui/utils/cn';
import clsx from 'clsx';

export type FeatureWithScreenshotConfig = {
  name: 'feature-with-screenshot';
  presentation?: 'creator';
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
};
export function FeatureWithScreenshot({config}: Props) {
  const creator = config.presentation === 'creator';
  const storefront = creator && config.mediaVariant !== 'checkout';
  const BadgeTag = creator ? 'p' : 'h2';
  const TitleTag = creator ? 'h2' : 'p';
  const isSmallPanel = config.inPanel && config.imageSize !== 'lg';
  const isLargePanel = config.inPanel && !isSmallPanel;

  const panelClassName =
    'overflow-hidden border border-border/80 bg-muted/40 dark:bg-card py-20 sm:rounded-3xl sm:py-24 lg:py-24 isolate';

  return (
    <div
      className={cn(
        'overflow-hidden',
        storefront ? 'py-16 sm:py-20 lg:py-24' : 'py-24 sm:py-32',
        config.forceDarkMode && 'dark',
        !config.inPanel && 'bg',
      )}
    >
      <section
        className={cn(isLargePanel && panelClassName, isLargePanel && 'mx-2')}
      >
        <div className={cn("mx-auto max-w-7xl px-6 lg:px-8", storefront && "px-5 sm:px-6")}>
          <div
            className={cn(
              'relative',
              isSmallPanel && panelClassName,
              isSmallPanel && 'px-6 sm:px-10 xl:px-24',
            )}
          >
            <div className={cn(
              'mx-auto grid max-w-2xl grid-cols-1 gap-x-8 gap-y-16 sm:gap-y-20 lg:mx-0 lg:max-w-none lg:grid-cols-2',
              storefront && 'items-center gap-y-10 sm:gap-y-12 lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)] lg:gap-x-12',
            )}>
              <div
                className={cn(
                  config.alignLeft
                    ? 'lg:ml-auto lg:pt-4 lg:pl-4'
                    : 'lg:pt-4 lg:pr-8',
                  storefront && 'min-w-0 lg:pt-0 lg:px-0',
                )}
              >
                <div className="lg:max-w-lg">
                  {config.badge ? (
                    <BadgeTag className={cn("text-base/7 font-semibold text-primary", storefront && "text-sm/6")}>
                      <Trans message={config.badge} />
                    </BadgeTag>
                  ) : null}
                  {config.title ? (
                    <TitleTag className={cn("mt-2 text-4xl font-semibold tracking-tight text-pretty text-foreground sm:text-5xl", storefront && "mt-3 text-3xl font-bold leading-[1.12] sm:text-4xl xl:text-5xl")}>
                      <Trans message={config.title} />
                    </TitleTag>
                  ) : null}
                  {config.description ? (
                    <p className={cn("mt-6 text-lg/8 text-muted-foreground", storefront && "mt-4 text-base/7 sm:text-lg/8")}>
                      <Trans message={config.description} />
                    </p>
                  ) : null}
                  <div className={cn("mt-10 max-w-xl space-y-8 text-base/7 text-muted-foreground lg:max-w-none", storefront && "mt-7 space-y-5 sm:mt-8")}>
                    {config.features?.map(feature => (
                      <div
                        key={feature.title}
                        className={cn("flex items-start gap-x-4.5", storefront && "gap-x-3") }
                      >
                        {feature.icon ? (
                          storefront ? (
                            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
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
                        <div>
                          <div className={cn("font-semibold text-foreground", storefront && "text-base/6")}>
                            <Trans message={feature.title} />
                          </div>{' '}
                          <div className={storefront ? 'mt-1 text-sm/6 sm:text-base/7' : undefined}>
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
                    config.alignLeft && (storefront ? 'lg:-order-1' : '-order-1 flex items-start justify-end'),
                    storefront && 'min-w-0',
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
                      src={config.image.src}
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

// Uploaded mockups already contain their own device and card edges.
function StorefrontArtwork({config}: Props) {
  if (!config.image?.src) return null;
  const showcase = config.mediaVariant === 'showcase';
  const product = showcase ? config.productImage : undefined;
  const sales = showcase ? config.salesImage : undefined;
  const mobile = config.mediaVariant === 'browser' ? config.mobileImage : undefined;
  const hasCards = Boolean(product?.src || sales?.src);

  return (
    <div
      data-slot="creator-storefront-artwork"
      className="relative isolate mx-auto w-full max-w-2xl"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[12%_8%] -z-10 rounded-full bg-primary/15 blur-3xl dark:bg-primary/20"
      />
      <div className={cn('relative', hasCards && 'mx-auto w-[46%]')}>
        <img
          src={config.image.src}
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
          src={product.src}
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
          src={sales.src}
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
          src={mobile.src}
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
  const browser = config.mediaVariant === 'browser';

  return (
    <div
      data-slot="creator-screenshot-frame"
      className={cn(
        'relative w-full max-w-2xl rounded-2xl border border-border bg-card p-2 shadow-lg sm:p-3',
        !browser && 'bg-muted/30',
      )}
    >
      {browser ? (
        <div aria-hidden="true" className="mb-2 flex items-center gap-1.5 px-1 py-1">
          <span className="size-2 rounded-full bg-foreground/15" />
          <span className="size-2 rounded-full bg-foreground/15" />
          <span className="size-2 rounded-full bg-foreground/15" />
        </div>
      ) : null}
      <img
        alt={config.imageAlt ?? ''}
        src={config.image.src}
        width={config.image.width}
        height={config.image.height}
        loading="lazy"
        decoding="async"
        className={cn(
          'block h-auto w-full rounded-xl border border-border/60 bg-background',
          browser && config.mobileImage?.src && 'pr-[13%]',
        )}
      />
      {browser && config.mobileImage?.src ? (
        <div className="absolute right-[1%] bottom-[-4%] w-[30%] overflow-hidden rounded-[1.3rem] border-[3px] border-foreground/85 bg-card shadow-xl">
          <img
            alt={config.mobileImageAlt ?? ''}
            src={config.mobileImage.src}
            width={config.mobileImage.width}
            height={config.mobileImage.height}
            loading="lazy"
            decoding="async"
            className="block h-auto w-full"
          />
        </div>
      ) : null}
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
            src={config.image.src}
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
