import {ConfigIcon} from '@common/ui/landing-page/config-icon';
import type {LandingPageImageConfig} from '@common/ui/landing-page/landing-page-config';
import {Trans} from '@ui/i18n/trans';
import {IconTree} from '@ui/icons/create-svg-icon';
import {getAssetUrl} from '@ui/utils/urls/get-asset-url';
import {cn} from '@ui/utils/cn';

export type FeaturesGridConfig = {
  name: 'features-grid';
  presentation?: 'journey' | 'catalog';
  title?: string;
  badge?: string;
  description?: string;
  maxColumns?: number;
  iconsOnTop?: boolean;
  mutedBg?: boolean;
  features?: {
    title: string;
    description: string;
    icon?: string | IconTree[];
    image?: LandingPageImageConfig;
  }[];
};

type FeaturesGridProps = {
  config: FeaturesGridConfig;
  showcase?: boolean;
};
export default function FeaturesGrid({config, showcase}: FeaturesGridProps) {
  if (config.presentation === 'journey') {
    return <CreatorJourney config={config} />;
  }
  if (config.presentation === 'catalog') {
    return <CreatorProductCatalog config={config} />;
  }

  return (
    <div
      className={cn(
        'py-16 sm:py-20 lg:py-24',
        config.mutedBg && 'bg-muted/40 dark:bg-card',
      )}
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          {config.badge ? (
            <p className="text-sm font-semibold text-primary">
              <Trans message={config.badge} />
            </p>
          ) : null}
          {config.title ? (
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">
              <Trans message={config.title} />
            </h2>
          ) : null}
          {config.description ? (
            <p className="mt-4 text-base/7 text-muted-foreground sm:text-lg">
              <Trans message={config.description} />
            </p>
          ) : null}
        </div>
        {showcase && config.features?.some(feature => feature.icon === 'insights') ? (
          <DashboardPreview />
        ) : null}
        <div
          className={cn(
            'mx-auto mt-10 sm:mt-12',
            `${config.maxColumns}` === '2' && 'max-w-2xl lg:max-w-4xl',
          )}
        >
          <dl
            className={cn(
              'mx-auto grid max-w-xl grid-cols-1 sm:grid-cols-2 lg:max-w-none',
              getColumnsClassName(config.maxColumns),
              `${config.maxColumns}` === '3' ? 'gap-x-8 gap-y-6 lg:gap-x-10' : 'gap-8',
            )}
          >
            {config.features?.map(feature => (
              <div
                key={feature.title}
                className={cn(
                  'flex min-w-0 items-start gap-x-3 gap-y-3 border-t border-border pt-5',
                  config.iconsOnTop && 'flex-col items-center',
                )}
              >
                {feature.icon ? (
                  <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-card-xs bg-primary/10 text-primary">
                    <ConfigIcon icon={feature.icon} className="size-5" />
                  </span>
                ) : null}
                <div
                  className={cn(
                    'min-w-0 flex-auto',
                    config.iconsOnTop && 'text-center',
                  )}
                >
                  <dt className="text-base/6 font-semibold text-foreground">
                    <Trans message={feature.title} />
                  </dt>
                  <dd className="mt-1 text-base/7 text-muted-foreground">
                    <Trans message={feature.description} />
                  </dd>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
}

function getColumnsClassName(maxColumns?: number | string): string {
  switch (`${maxColumns}`) {
    case '4':
      return 'lg:grid-cols-4';
    case '3':
      return 'lg:grid-cols-3';
    default:
      return 'lg:grid-cols-2'; // default to 2 columns
  }
}

/**
 * Linket's editorial three-step journey. Based on the free numbered-process
 * pattern, with optional images instead of icon-heavy feature cards.
 * Standard feature grids continue using the original renderer above.
 */
function CreatorJourney({config}: FeaturesGridProps) {
  return (
    <section
      aria-label={config.title}
      className={cn(
        'overflow-hidden py-16 sm:py-20 lg:py-24',
        config.mutedBg && 'bg-muted/40 dark:bg-card',
      )}
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          {config.badge ? (
            <p className="text-sm font-semibold text-primary">
              <Trans message={config.badge} />
            </p>
          ) : null}
          {config.title ? (
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">
              <Trans message={config.title} />
            </h2>
          ) : null}
          {config.description ? (
            <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">
              <Trans message={config.description} />
            </p>
          ) : null}
        </div>
        <ol className="mt-10 grid grid-cols-1 gap-4 sm:mt-12 md:grid-cols-3 md:gap-5 lg:gap-6">
          {config.features?.map((feature, index) => (
            <li
              key={`${index}-${feature.title}`}
              className="relative flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-card"
            >
              <div className="relative overflow-hidden border-b border-border bg-muted/40">
                {feature.image?.src ? (
                  <img
                    alt=""
                    src={getAssetUrl(feature.image.src)}
                    width={feature.image.width}
                    height={feature.image.height}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[16/10] w-full object-contain p-4 sm:p-5"
                  />
                ) : (
                  <div aria-hidden="true" className="aspect-[16/10] w-full bg-linear-to-br from-primary/10 via-muted/40 to-background" />
                )}
              </div>
              <div className="flex flex-1 items-start gap-3 p-5 lg:p-6">
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold tabular-nums text-primary"
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="text-base/6 font-semibold text-foreground">
                    <Trans message={feature.title} />
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    <Trans message={feature.description} />
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/**
 * An image-first product showcase for creators. Local, uploaded or licensed
 * images can be assigned individually in the existing landing-page editor.
 * The icon fallback preserves customized feature cards until media is chosen.
 */
function CreatorProductCatalog({config}: FeaturesGridProps) {
  return (
    <section
      aria-label={config.title}
      className={cn(
        'py-16 sm:py-20 lg:py-24',
        config.mutedBg && 'bg-muted/40 dark:bg-card',
      )}
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          {config.badge ? (
            <p className="text-sm font-semibold text-primary">
              <Trans message={config.badge} />
            </p>
          ) : null}
          {config.title ? (
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">
              <Trans message={config.title} />
            </h2>
          ) : null}
          {config.description ? (
            <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-lg">
              <Trans message={config.description} />
            </p>
          ) : null}
        </div>
        <ul className="mt-10 grid grid-cols-1 gap-4 sm:mt-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {config.features?.map((feature, index) => (
            <li
              key={`${index}-${feature.title}`}
              className="group flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-card"
            >
              <div className="flex aspect-[16/10] items-center justify-center overflow-hidden border-b border-border bg-primary/5">
                {feature.image?.src ? (
                  <img
                    alt=""
                    src={getAssetUrl(feature.image.src)}
                    width={feature.image.width}
                    height={feature.image.height}
                    loading="lazy"
                    decoding="async"
                    className="size-full object-contain p-4 sm:p-5"
                  />
                ) : feature.icon ? (
                  <div aria-hidden="true" className="flex size-16 items-center justify-center rounded-card-sm bg-primary/10 text-primary ring-1 ring-primary/10">
                    <ConfigIcon icon={feature.icon} className="size-8" />
                  </div>
                ) : (
                  <div aria-hidden="true" className="size-16 rounded-2xl border border-border/70 bg-background/60" />
                )}
              </div>
              <div className="flex-1 p-5 lg:p-6">
                <h3 className="text-base/6 font-semibold text-foreground">
                  <Trans message={feature.title} />
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  <Trans message={feature.description} />
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function DashboardPreview() {
  return (
    <figure className="creator-dashboard-preview">
      <figcaption>
        <strong><Trans message="Sales overview" /></strong>
        <span><Trans message="Sample data" /></span>
      </figcaption>
      <div className="creator-dashboard-summary">
        <div>
          <Trans message="Total sales" />
          <strong>1,250.00 Br</strong>
          <Trans message="5 orders" />
        </div>
        <div>
          <svg viewBox="0 0 350 100" role="img" aria-label="0, 1, 0, 2, 1, 0, 1">
            {[0, 1, 0, 2, 1, 0, 1].map((orders, day) => (
              <rect key={day} x={day * 50 + 7} y={96 - orders * 44}
                width="36" height={4 + orders * 44} rx="3" fill="currentColor" />
            ))}
          </svg>
          <Trans message="Daily orders · Last 7 days" />
        </div>
      </div>
      <div className="creator-dashboard-order">
        <span><Trans message="Latest order" /></span>
        <strong>Arden Brand Kit</strong>
        <span>250.00 Br</span>
      </div>
    </figure>
  );
}
