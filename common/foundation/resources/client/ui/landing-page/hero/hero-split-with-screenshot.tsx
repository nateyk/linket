import {BaseHeroConfig} from '@common/ui/landing-page/hero/base-hero-config';
import {CreatorStorefrontPreview} from '@common/ui/landing-page/hero/creator-storefront-preview';
import {CreatorMarketingHero} from '@common/ui/landing-page/hero/creator-marketing-hero';
import {
  BgColors,
  Buttons,
  Description,
  Heading,
} from '@common/ui/landing-page/hero/shared';
import {LandingPageContext} from '@common/ui/landing-page/landing-page-context';
import type {LandingPageImageConfig} from '@common/ui/landing-page/landing-page-config';
import {Logo} from '@common/ui/navigation/navbar/logo';
import {getAssetUrl} from '@ui/utils/urls/get-asset-url';
import {Trans} from '@ui/i18n/trans';
import {useIsDarkMode} from '@ui/themes/use-is-dark-mode';
import {cn} from '@ui/utils/cn';
import {motion, useReducedMotion} from 'framer-motion';
import {useContext} from 'react';

export type HeroSplitWithScreenshotConfig = BaseHeroConfig & {
  name: 'hero-split-with-screenshot';
  supportingImages?: LandingPageImageConfig[];
  deviceMockup?: boolean;
  showStorefrontPreview?: boolean;
  showcaseLayout?: boolean;
  showcaseImage?: LandingPageImageConfig;
  imageAlt?: string;
};

type Props = {
  config: HeroSplitWithScreenshotConfig;
};
export function HeroSplitWithScreenshot({config}: Props) {
  const {heroSearchBarSlot} = useContext(LandingPageContext);
  const SearchBarCmp = config.showSearchBarSlot
    ? (heroSearchBarSlot ?? null)
    : null;
  const siteIsInDarkMode = useIsDarkMode();
  const creator = config.presentation === 'creator';
  const centeredShowcase = creator && config.showStorefrontPreview === true;
  const showCollage =
    creator &&
    config.deviceMockup !== true &&
    Boolean(config.supportingImages?.[0]?.src && config.supportingImages?.[1]?.src);
  // Previously uploaded single-image creator heroes need no extra setting.
  // Explicit device mode also takes precedence over saved collage images.
  const directImage = creator && !showCollage;
  const isDarkMode = siteIsInDarkMode || config.forceDarkMode;
  if (centeredShowcase) {
    return <CreatorShowcaseHero config={config} />;
  }
  return (
    <div
      className={cn(
        'relative isolate overflow-hidden bg-background text-foreground',
        config.showAsPanel && 'm-2 rounded-3xl',
        config.forceDarkMode && 'dark',
      )}
    >
      {!creator && <GridDecoration />}
      {!directImage && <ColorSplash />}
      {config.bgColors ? <BgColors config={config} /> : null}
      <div className={cn(
        creator
          ? "mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 sm:px-6 sm:py-20 lg:grid-cols-2 lg:gap-12 lg:px-8 lg:py-24"
          : "mx-auto max-w-7xl px-6 pt-10 pb-24 sm:pb-32 lg:flex lg:px-8 lg:py-40",
        directImage && "gap-8 py-14 sm:gap-10 sm:py-20 lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)] lg:gap-12 lg:py-24",
      )}>
        <div className={cn("mx-auto max-w-2xl lg:mx-0 lg:shrink-0 lg:pt-8", directImage && "w-full min-w-0 lg:pt-0")}>
          {!creator && <Logo className="h-10" color={isDarkMode ? 'light' : 'dark'} url="/" />}
          {config.badge ? (
            <div className={cn("w-fit max-w-full rounded-badge bg-primary/10 px-3 py-1.5 text-sm/6 font-medium text-primary ring-1 ring-primary/10 ring-inset", creator ? "mt-2" : "mt-24 sm:mt-32 lg:mt-16")}>
              <Trans message={config.badge} />
            </div>
          ) : null}
          {config.title ? (
            <Heading className={directImage ? "mt-5 max-w-xl text-4xl! font-bold! text-balance! leading-[1.08]! sm:text-5xl! xl:text-6xl!" : creator ? "mt-6 max-w-2xl text-4xl! leading-[1.08]! sm:text-6xl!" : "mt-10"}>
              <Trans message={config.title} />
            </Heading>
          ) : null}
          {config.description ? (
            <Description className={creator ? "mt-5 max-w-lg text-base/7! font-normal! sm:text-lg/8!" : "mt-8"}>
              <Trans message={config.description} />
            </Description>
          ) : null}
          {SearchBarCmp && !config.buttons?.length ? (
            <div className="light mt-10 pb-12.5 text-muted-foreground">
              <SearchBarCmp background="bg-white" config={config} />
            </div>
          ) : null}
          {config.buttons?.length ? (
            <Buttons
              buttons={config.buttons}
              className={cn('mt-8 flex-wrap gap-3', creator && 'max-sm:[&>a]:w-full [&>a]:min-h-12 [&>a]:px-5')}
            />
          ) : null}
        </div>
        {config.image ? (
          <div className={creator ? "mx-auto w-full min-w-0 max-w-full" : "mx-auto mt-16 flex max-w-2xl sm:mt-24 lg:mt-0 lg:mr-0 lg:ml-10 lg:max-w-none lg:flex-none xl:ml-32"}>
            <div className={creator ? "w-full min-w-0" : "max-w-3xl flex-none sm:max-w-5xl lg:max-w-none"}>
              {directImage ? (
                <div
                  data-slot="creator-device-mockup"
                  className="relative isolate mx-auto w-full min-w-0 max-w-2xl lg:max-w-none"
                >
                  <div
                    data-slot="creator-hero-artwork"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -z-10"
                  >
                    <div className="absolute inset-[6%_4%] rounded-full bg-primary/15 blur-3xl dark:bg-primary/20" />
                    <div
                      className="absolute inset-0 text-primary opacity-20 dark:opacity-25"
                      style={{
                        backgroundImage: 'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
                        backgroundSize: '40px 40px',
                        maskImage: 'radial-gradient(ellipse at center, black 10%, transparent 72%)',
                      }}
                    />
                  </div>
                  <img
                    alt={config.imageAlt ?? 'Example Linket storefront on desktop and mobile'}
                    src={getAssetUrl(config.image.src)}
                    width={config.image.width}
                    height={config.image.height}
                    fetchPriority="high"
                    decoding="async"
                    className="relative block h-auto w-full object-contain"
                  />
                </div>
              ) : showCollage && config.supportingImages ? (
                <CreatorHeroCollage
                  image={config.image}
                  supportingImages={config.supportingImages}
                />
              ) : (
                <div className="-m-2 rounded-2xl border bg-muted/60 p-2 lg:-m-4 lg:rounded-3xl lg:p-4">
                  <img
                    alt=""
                    src={getAssetUrl(config.image.src)}
                    width={config.image.width}
                    height={config.image.height}
                    className="w-304 rounded-md border shadow-2xl"
                  />
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function CreatorShowcaseHero({config}: Props) {
  const {heroSearchBarSlot} = useContext(LandingPageContext);
  const SearchBar = config.showSearchBarSlot ? heroSearchBarSlot : null;

  if (config.showcaseLayout) {
    return (
      <>
        <CreatorMarketingHero config={config} />
        <section className="creator-showcase-statement">
          <div>
            <p className="creator-showcase-eyebrow"><Trans message="Linket for creators" /></p>
            <h2><Trans message="Give your products, courses, and services a home you can share." /></h2>
          </div>
          {config.buttons?.[0] ? <Buttons buttons={[config.buttons[0]]} className="creator-showcase-actions" /> : null}
        </section>
      </>
    );
  }

  return (
    <>
      <section className={cn(
        'relative isolate overflow-hidden bg-background text-foreground',
        config.showAsPanel && 'm-2 rounded-3xl',
        config.forceDarkMode && 'dark',
      )}>
        {config.bgColors ? <BgColors config={config} /> : null}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-linear-to-t from-primary/10 via-muted/40 to-transparent" />
        <div className="mx-auto max-w-7xl px-5 pt-12 pb-10 sm:px-6 sm:pt-16 lg:px-8 lg:pb-14">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            {config.badge ? (
              <p className="rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary ring-1 ring-inset ring-primary/15">
                <Trans message={config.badge} />
              </p>
            ) : null}
            {config.title ? (
              <h1 className="mt-5 max-w-3xl text-4xl font-extrabold tracking-tight text-balance leading-[1.04] sm:text-5xl lg:text-6xl">
                <Trans message={config.title} />
              </h1>
            ) : null}
            {config.description ? (
              <p className="mt-5 max-w-xl text-base/7 text-muted-foreground sm:text-lg/8">
                <Trans message={config.description} />
              </p>
            ) : null}
            {SearchBar && !config.buttons?.length ? (
              <div className="mt-7 w-full text-muted-foreground">
                <SearchBar background="bg-background" config={config} />
              </div>
            ) : null}
            {config.buttons?.length ? (
              <Buttons buttons={config.buttons} className="mt-7 flex-wrap justify-center gap-3 [&>a]:min-h-12 [&>a]:px-5" />
            ) : null}
          </div>
          <div className="mx-auto mt-10 max-w-5xl sm:mt-12 lg:mt-14">
            <CreatorStorefrontPreview />
          </div>
        </div>
      </section>
      <section className="dark bg-background text-foreground">
        <div className="mx-auto flex max-w-5xl flex-col gap-6 px-5 py-10 sm:px-6 sm:py-14 md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="max-w-xl">
            <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase"><Trans message="Linket for creators" /></p>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-balance sm:text-3xl"><Trans message="Everything you create, in one place." /></h2>
            <p className="mt-2 text-base/7 text-muted-foreground"><Trans message="Give your products, courses, and services a home you can share." /></p>
          </div>
          {config.buttons?.[0] ? <Buttons buttons={[config.buttons[0]]} className="shrink-0 [&>a]:min-h-12 [&>a]:px-5" /> : null}
        </div>
      </section>
    </>
  );
}

type CreatorHeroCollageProps = {
  image: LandingPageImageConfig;
  supportingImages: LandingPageImageConfig[];
};

// The storefront image remains the focus. Two optional supporting images can
// be replaced independently in the landing-page editor. The static image
// fallback above remains available for existing/customized landing pages.
function CreatorHeroCollage({
  image,
  supportingImages,
}: CreatorHeroCollageProps) {
  const reducedMotion = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="relative isolate mx-auto aspect-[5/4] w-full max-w-152 sm:aspect-[6/5] lg:aspect-[5/4]"
    >
      <div className="pointer-events-none absolute inset-[12%_8%] -z-10 rounded-full bg-primary/10 blur-3xl" />
      <motion.div
        initial={false}
        animate={reducedMotion ? undefined : {y: [0, -3, 0]}}
        transition={{duration: 8, repeat: Infinity, ease: 'easeInOut'}}
        className="absolute top-[7%] left-[4%] z-0 w-[49%] -rotate-6 overflow-hidden rounded-2xl border border-border bg-card p-1.5 shadow-lg"
      >
        <img
          src={getAssetUrl(supportingImages[0].src)}
          alt=""
          width={supportingImages[0].width}
          height={supportingImages[0].height}
          loading="lazy"
          decoding="async"
          className="aspect-[4/3] w-full rounded-xl object-cover"
        />
      </motion.div>
      <motion.div
        initial={false}
        animate={reducedMotion ? undefined : {y: [0, 3, 0]}}
        transition={{duration: 10, repeat: Infinity, ease: 'easeInOut'}}
        className="absolute top-[4%] right-[3%] z-10 w-[46%] rotate-6 overflow-hidden rounded-2xl border border-border bg-card p-1.5 shadow-lg"
      >
        <img
          src={getAssetUrl(supportingImages[1].src)}
          alt=""
          width={supportingImages[1].width}
          height={supportingImages[1].height}
          loading="lazy"
          decoding="async"
          className="aspect-[4/3] w-full rounded-xl object-cover"
        />
      </motion.div>
      <div className="absolute inset-x-[7%] bottom-[7%] z-20 overflow-hidden rounded-2xl border border-primary/15 bg-background p-1.5 shadow-xl sm:p-2">
        <img
          src={getAssetUrl(image.src)}
          alt=""
          width={image.width}
          height={image.height}
          decoding="async"
          className="block h-auto w-full rounded-xl"
        />
      </div>
    </div>
  );
}

function GridDecoration() {
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 -z-10 size-full mask-[radial-gradient(100%_100%_at_top_right,white,transparent)] stroke-border"
    >
      <defs>
        <pattern
          x="50%"
          y={-1}
          id="0787a7c5-978c-4f66-83c7-11c213f99cb7"
          width={200}
          height={200}
          patternUnits="userSpaceOnUse"
        >
          <path d="M.5 200V.5H200" fill="none" />
        </pattern>
      </defs>
      <svg x="50%" y="-1" className="overflow-visible fill-muted">
        <path
          d="M-200 0h201v201h-201Z M600 0h201v201h-201Z M-400 600h201v201h-201Z M200 800h201v201h-201Z"
          strokeWidth={0}
        ></path>
      </svg>
      <rect
        fill="url(#0787a7c5-978c-4f66-83c7-11c213f99cb7)"
        width="100%"
        height="100%"
        strokeWidth={0}
      />
    </svg>
  );
}

function ColorSplash() {
  return (
    <div
      aria-hidden="true"
      className="absolute top-2.5 left-[calc(50%-4rem)] -z-10 transform-gpu blur-3xl sm:left-[calc(50%-18rem)] lg:top-[calc(50%-30rem)] lg:left-12 xl:left-[calc(50%-24rem)]"
    >
      <div className="aspect-1108/632 w-277 rounded-[42%_58%_46%_54%] bg-linear-to-r from-primary/25 to-primary opacity-40" />
    </div>
  );
}

