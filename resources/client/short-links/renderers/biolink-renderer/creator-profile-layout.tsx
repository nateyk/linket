import {
  CreatorProfileConfig,
  getCreatorProfileConfig,
} from '@app/dashboard/stores/store-editor/creator-profile-types';
import {formatSkillLabel} from '@app/dashboard/stores/store-editor/skills-chips-field';
import {StorePreviewSection} from '@app/dashboard/stores/store-editor/store-preview-protocol';
import {Biolink} from '@app/gen/schemas/biolink';
import {
  SocialsList,
  SocialsType,
} from '@app/dashboard/stores/store-editor/content/widgets/socials-widget/socials-list';
import {ShopWidgetRenderer, loadPublicStoreProducts, PUBLIC_CATALOG_FRESH_MS} from '@app/dashboard/stores/store-editor/content/widgets/shop-widget/shop-widget-renderer';
import {ServicesSection} from '@app/services/public/services-section';
import {MessagingContactAction} from '@app/messaging/messaging-contact-dialog';
import {CreatorFollowAction} from '@app/creator-follows/creator-follow-action';
import {
  biolinkAvatarClassName,
  biolinkControlHoverClassName,
  biolinkSurfaceClassName,
  resolveBiolinkButtonAppearance,
  resolveBiolinkContainerRadius,
  resolveBiolinkPublicAppearanceStyle,
  shouldUseLightBiolinkLogo,
} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {BiolinkWidget} from '@app/gen/schemas/biolink-widget';
import {AdHost} from '@common/admin/ads/ad-host';
import {brandingLogoUrl} from '@common/ui/navigation/navbar/branding-logo-url';
import {Avatar} from '@shadcn/avatar/avatar';
import {Badge} from '@shadcn/badge/badge';
import {LinkButton} from '@shadcn/button/button';
import BottomNavBar from '@shadcn/bottom-nav-bar';
import {Card} from '@shadcn/card/card';
import {Popover} from '@shadcn/popover/popover';
import {Trans} from '@ui/i18n/trans';
import {message} from '@ui/i18n/message';
import {useTrans} from '@ui/i18n/use-trans';
import {useSettings} from '@ui/settings/use-settings';
import {useIsDarkMode} from '@ui/themes/use-is-dark-mode';
import {cn} from '@ui/utils/cn';
import {isAbsoluteUrl} from '@ui/utils/urls/is-absolute-url';
import {
  BadgeCheckIcon,
  Share2Icon,
  CheckIcon,
  BriefcaseBusinessIcon,
  UserIcon,
  PackageIcon,
  InfoIcon,
} from 'lucide-react';
import {renderAboutHtml} from './about-markdown';
import {StoreFront} from './store-front';
import {Background} from './biolink-background';
import {Link} from 'react-router';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

interface CreatorProfileLayoutProps {
  biolink: Biolink;
  appearance: BiolinkAppearanceConfig | null;
  content: NonNullable<Biolink['content']>;
  profileConfig?: CreatorProfileConfig;
  showAds?: boolean;
  /** Phone preview frame renders only the mobile 393px branch. */
  isPreview?: boolean;
  /** Section the editor's current tab maps to; only set in preview mode. */
  previewSection?: StorePreviewSection;
}

export function CreatorProfileLayout({
  biolink,
  appearance,
  content,
  profileConfig,
  showAds,
  isPreview = false,
  previewSection,
}: CreatorProfileLayoutProps) {
  const profile = useMemo(
    () => profileConfig || getCreatorProfileConfig(biolink),
    [profileConfig, biolink],
  );
  const {mainRef, mobileRef, desktopRef, visibleBranches} = useVisibleStorefrontBranches(isPreview);
  const activeContent = content.filter(item => item.active);
  const shopWidget = activeContent
    .filter(item => item.model_type === 'biolinkWidget' && item.type === 'shop')
    .at(-1) as BiolinkWidget | undefined;

  return (
    <main ref={mainRef} className="relative z-4 min-h-screen px-4 pt-[max(1.25rem,var(--safe-top,env(safe-area-inset-top,0px)))] pb-[calc(6rem_+_var(--safe-bottom,env(safe-area-inset-bottom,0px)))] sm:px-6 sm:pt-8 @4xl:px-8 @4xl:py-10">
      <div ref={mobileRef} className="mx-auto w-full max-w-7xl @4xl:hidden">
        {visibleBranches.mobile && <MobileCreatorProfile
          biolink={biolink}
          appearance={appearance}
          profile={profile}
          shopWidget={shopWidget}
          showAds={showAds}
          previewSection={previewSection}
          isPreview={isPreview}
        />}
      </div>

      {!isPreview && (
        <div ref={desktopRef} data-testid="creator-desktop-layout" className="mx-auto hidden w-full max-w-7xl gap-6 @4xl:grid @4xl:grid-cols-[360px_minmax(0,1fr)] @4xl:items-start @4xl:gap-8">
          {visibleBranches.desktop && <>
          <CreatorCard
            biolink={biolink}
            appearance={appearance}
            profile={profile}
          />

          <div className="flex min-w-0 flex-col gap-6">
            {showAds && <AdHost slot="biolink_top" />}
            <CreatorProfileContent
              profile={profile}
              shopWidget={shopWidget}
              biolink={biolink}
              appearance={appearance}
            />
          </div>
          </>}
        </div>
      )}
    </main>
  );
}

function useVisibleStorefrontBranches(isPreview: boolean) {
  const mainRef = useRef<HTMLElement>(null);
  const mobileRef = useRef<HTMLDivElement>(null);
  const desktopRef = useRef<HTMLDivElement>(null);
  const [visibleBranches, setVisibleBranches] = useState({mobile: true, desktop: false});

  // The CSS container query is the source of truth, including embedded frames
  // and zoom. Avoid mounting hidden cards, effects and catalog image requests.
  useLayoutEffect(() => {
    const main = mainRef.current;
    const update = () => {
      const isVisible = (node: HTMLElement | null) => node !== null && getComputedStyle(node).display !== 'none';
      const mobile = isPreview || isVisible(mobileRef.current);
      const desktop = !isPreview && isVisible(desktopRef.current);
      setVisibleBranches(previous => previous.mobile === mobile && previous.desktop === desktop ? previous : {mobile, desktop});
    };
    update();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update);
    if (main) observer?.observe(main);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [isPreview]);

  return {mainRef, mobileRef, desktopRef, visibleBranches};
}

/**
 * A storefront section can be addressed directly, so a link can return a
 * visitor to the section they were browsing instead of the default tab.
 * Read-only on purpose: nothing writes the query string, so dashboard editor
 * previews (which render this layout too) are never touched.
 */
function requestedSection(): string | null {
  if (typeof window === 'undefined') return null;

  const value = new URLSearchParams(window.location.search).get('section');

  return value && ['profile', 'products', 'services', 'about'].includes(value)
    ? value
    : null;
}

function MobileCatalogHeading({
  title,
  appearance,
  profile,
  url,
}: {
  title: string;
  appearance: BiolinkAppearanceConfig | null;
  profile: CreatorProfileConfig;
  url?: string | null;
}) {
  const {trans} = useTrans();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function shareStore() {
    if (!url) return;
    const href = new URL(url, window.location.origin).href;
    if (navigator.share) {
      try {
        await navigator.share({title: profile.display_name, url: href});
        return;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
    } catch {
      window.prompt(trans(message('Copy link')), href);
    }
  }

  return (
    <div
      data-testid="mobile-catalog-heading"
      className="sticky top-[var(--safe-top,env(safe-area-inset-top,0px))] z-10 -mx-4 mb-3 isolate sm:-mx-6"
    >
      <Background
        appearance={appearance}
        viewportFixed
        omitNoiseDef
        className="top-0 pointer-events-none h-[calc(100%+1rem)] [mask-image:linear-gradient(to_bottom,black_calc(100%_-_1.5rem),rgb(0_0_0/0.92)_calc(100%_-_1.15rem),rgb(0_0_0/0.5)_calc(100%_-_0.65rem),rgb(0_0_0/0.1)_calc(100%_-_0.2rem),transparent)]"
      />
      <h2 className="sr-only">{title}</h2>
      <div className="relative flex min-w-0 items-center gap-2.5 px-4 py-1.5 text-[var(--biolink-text)] sm:px-6">
        <Avatar.Root className={cn(biolinkAvatarClassName, 'size-10 shrink-0')}>
          <Avatar.Image src={profile.avatar_url} alt="" decoding="async" />
          <Avatar.ColorFallback aria-hidden="true">{profile.display_name}</Avatar.ColorFallback>
        </Avatar.Root>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold" title={profile.display_name}>
            {profile.display_name}
          </p>
          {profile.available_for_work && (
            <p className="flex min-w-0 items-center gap-1.5 text-xs leading-4 text-[var(--biolink-muted-text)]">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[var(--biolink-positive)]" />
              <span className="min-w-0 truncate">
                <Trans message="Available for work" />
              </span>
            </p>
          )}
        </div>
        {url && (
          <button
            type="button"
            aria-label={trans(message('Share'))}
            onClick={shareStore}
            className={cn(
              biolinkControlHoverClassName,
              'grid size-11 shrink-0 place-items-center rounded-button text-[var(--biolink-text)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--biolink-focus)]',
            )}
          >
            {copied ? <CheckIcon aria-hidden="true" size={18} /> : <Share2Icon aria-hidden="true" size={18} />}
            <span role="status" className="sr-only">{copied && <Trans message="Link copied" />}</span>
          </button>
        )}
      </div>
    </div>
  );
}

function useWarmMobileProducts(storeId: number, enabled: boolean) {
  // Warm only the product data after the profile has painted. On constrained
  // connections respect data saving; selecting Products still loads it directly.
  // The same query key deduplicates the in-flight request on a fast tab tap.
  useEffect(() => {
    if (!enabled) return;
    const connection = (navigator as Navigator & {connection?: {saveData?: boolean; effectiveType?: string}}).connection;
    if (connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType ?? '')) return;
    const warm = () => {void loadPublicStoreProducts(storeId, PUBLIC_CATALOG_FRESH_MS).catch(() => {});};
    if (typeof requestIdleCallback !== 'undefined') {
      const callback = requestIdleCallback(warm, {timeout: 1500});
      return () => cancelIdleCallback(callback);
    }
    const timer = window.setTimeout(warm, 500);
    return () => window.clearTimeout(timer);
  }, [enabled, storeId]);

}

function MobileCreatorProfile({
  biolink,
  appearance,
  profile,
  shopWidget,
  showAds = false,
  previewSection,
  isPreview,
}: {
  biolink: Biolink;
  appearance: BiolinkAppearanceConfig | null;
  profile: CreatorProfileConfig;
  shopWidget?: BiolinkWidget;
  showAds?: boolean;
  previewSection?: StorePreviewSection;
  isPreview: boolean;
}) {
  const configuredProductIds = Array.isArray(shopWidget?.config?.product_ids)
    ? shopWidget.config.product_ids
    : [];
  const hasProducts =
    !!shopWidget &&
    (typeof biolink.public_item_count === 'number'
      ? biolink.public_item_count > 0
      : configuredProductIds.length > 0);
  const hasAbout = hasVisibleAbout(profile.about_html);
  const hasServices = serviceCount(biolink) > 0;
  const showNavigation = hasProducts || hasServices || hasAbout;
  // Mobile public storefronts open with the creator identity. Explicit
  // ?section=... links remain intact, as does editor-directed preview navigation.
  const [activeTab, setActiveTab] = useState(() => {
    const requested = requestedSection();

    if (requested === 'services' && hasServices) return 'services';
    if (requested === 'products' && hasProducts) return 'products';
    if (requested === 'about' && hasAbout) return 'about';
    if (requested === 'profile') return 'profile';

    if (isPreview && hasProducts) return 'products';
    if (isPreview && hasServices) return 'services';
    return 'profile';
  });
  useWarmMobileProducts(biolink.id, !isPreview && hasProducts && activeTab === 'profile');

  const {trans} = useTrans();
  const biolinkNavItems = [
    {label: trans(message('Profile')), icon: UserIcon, value: 'profile'},
    ...(hasProducts
      ? [{label: trans(message('Products')), icon: PackageIcon, value: 'products'}]
      : []),
    ...(hasServices
      ? [
          {
            label: trans(message('Services')),
            icon: BriefcaseBusinessIcon,
            value: 'services',
          },
        ]
      : []),
    ...(hasAbout
      ? [{label: trans(message('About')), icon: InfoIcon, value: 'about'}]
      : []),
  ];
  const buttonAppearance = useMemo(
    () => resolveBiolinkButtonAppearance(appearance),
    [appearance],
  );

  // Nav buttons and the editor's tab sync share this exact path: switch
  // section, jump back to the top (instant — no smooth animation, so
  // prefers-reduced-motion is honored by construction).
  const selectSection = useCallback((value: string) => {
    setActiveTab(value);
    window.scrollTo({top: 0});
  }, []);

  // The editor posts its mapped section on tab changes only (A-06): the
  // preview follows when the editor moves, and never fights a section the
  // visitor tapped by hand — that only changes when this prop changes.
  // Missing sections fall back to Products when the shop exists, else Profile.
  const navItemsRef = useRef(biolinkNavItems);
  navItemsRef.current = biolinkNavItems;
  useEffect(() => {
    if (previewSection === undefined) return;
    const items = navItemsRef.current;
    const target = items.some(item => item.value === previewSection)
      ? previewSection
      : items.some(item => item.value === 'products')
        ? 'products'
        : items.some(item => item.value === 'services')
          ? 'services'
          : 'profile';
    selectSection(target);
  }, [previewSection, selectSection]);

  // Mobile is navigation, not tabs: the bottom bar is a real nav (buttons
  // with aria-pressed) switching plain sections — never a tablist without
  // tabs, which announced toggles as tabpanels with no associated tab.
  // Each section carries its own translated label for AT.
  const sectionLabel =
    activeTab === 'products'
      ? trans(message('Products'))
      : activeTab === 'services'
        ? trans(message('Services'))
        : activeTab === 'about'
          ? trans(message('About'))
          : trans(message('Profile'));

  return (
    <div className="relative min-w-0 gap-0">
      {activeTab === 'profile' && (
        <section
          aria-label={trans(message('Profile'))}
          className="min-w-0 pb-20 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <CreatorCard biolink={biolink} appearance={appearance} profile={profile} />
          {showAds && (
            <div className="mt-4">
              <AdHost slot="biolink_top" />
            </div>
          )}
          {/* Profile is identity only on mobile. Products/About switch via
              bottom nav so content is not duplicated under a second control. */}
        </section>
      )}

      {hasProducts && activeTab === 'products' && (
        <section
          aria-label={trans(message('Products'))}
          className="min-w-0 pb-20 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <MobileCatalogHeading
            profile={profile}
            url={biolink.short_url}
            title={trans(message('Products'))}
            appearance={appearance}
          />
          <ShopSection
            widget={shopWidget}
            biolink={biolink}
            appearance={appearance}
            showHeading={false}
            reuseCatalog={!isPreview}
          />
        </section>
      )}

      {hasServices && activeTab === 'services' && (
        <section
          aria-label={trans(message('Services'))}
          className="min-w-0 pb-20 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <MobileCatalogHeading
            profile={profile}
            url={biolink.short_url}
            title={trans(message('Services'))}
            appearance={appearance}
          />
          <ServicesSection
            biolink={biolink}
            appearance={appearance}
            showHeading={false}
            reuseCatalog={!isPreview}
          />
        </section>
      )}

      {hasAbout && activeTab === 'about' && (
        <section
          aria-label={trans(message('About'))}
          className="min-w-0 pb-20 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <AboutSection profile={profile} appearance={appearance} />
        </section>
      )}
      <span className="sr-only" role="status">
        {sectionLabel}
      </span>

      {showNavigation && (
        <div className="flex justify-center py-6 @4xl:hidden">
          <BottomNavBar
            items={biolinkNavItems.map(item => ({label: item.label, icon: item.icon}))}
            activeIndex={biolinkNavItems.findIndex(item => item.value === activeTab)}
            onIndexChange={(idx: number) => {
              const item = biolinkNavItems[idx];
              if (item) {
                selectSection(item.value);
              }
            }}
            radius="rounded-button"
            // Shell + idle items use --biolink-* so the bar stays in the buyer
            // world (dashboard bg-card/muted leaked a dark pill on light pages).
            className={cn(
              biolinkSurfaceClassName,
              'rounded-card supports-[backdrop-filter]:bg-[var(--biolink-surface)]',
            )}
            inactiveButtonClassName={cn(
              biolinkControlHoverClassName,
              'text-[var(--biolink-text)] focus-visible:outline-[var(--biolink-focus)]',
            )}
            activeButtonClassName={buttonAppearance.className}
            activeButtonStyle={buttonAppearance.style}
            stickyBottom
          />
        </div>
      )}
    </div>
  );
}

const skillChipClassName =
  // Tinted fill + thin ring so chips read on the white card face
  // (surface-muted alone washed out to white). Radius follows Appearance ->
  // Corner roundness (`rounded-badge`).
  'h-auto max-w-full min-w-0 truncate whitespace-nowrap rounded-badge border-transparent bg-[color-mix(in_srgb,var(--biolink-text)_8%,var(--biolink-surface))]! px-2.5 py-1 text-xs font-medium leading-snug text-[var(--biolink-text)]! ring-1 ring-(color:--biolink-border)';

const overflowSkillTriggerClassName = cn(
  biolinkControlHoverClassName,
  'inline-flex h-auto min-h-6 shrink-0 cursor-pointer items-center justify-center rounded-badge bg-[var(--biolink-surface)] px-2.5 py-1 text-xs leading-snug font-medium tabular-nums text-[var(--biolink-text)] ring-1 ring-(color:--biolink-border) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--biolink-focus)]',
  'data-popup-open:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_13%,var(--biolink-overlay-surface))] data-popup-open:ring-[var(--biolink-interaction-accent)]',
);

/**
 * Pure row-wrap calculator that caps rendered skill chips at `maxRows` (default 2)
 * while reserving end-of-row space for the `+N` overflow badge whenever any
 * skills cannot fit cleanly on the second row.
 */
export function computeVisibleSkillCount({
  itemWidths,
  overflowBadgeWidth,
  containerWidth,
  gap = 6,
  maxRows = 2,
}: {
  itemWidths: number[];
  overflowBadgeWidth: number;
  containerWidth: number;
  gap?: number;
  maxRows?: number;
}): number {
  const total = itemWidths.length;
  if (total === 0 || containerWidth <= 0) {
    return total;
  }

  const fitsWithinMaxRows = (widths: number[]) => {
    let row = 1;
    let rowWidth = 0;

    for (const rawWidth of widths) {
      const width = Math.min(rawWidth, containerWidth);
      const nextWidth = rowWidth === 0 ? width : rowWidth + gap + width;
      if (nextWidth <= containerWidth + 0.5) {
        rowWidth = nextWidth;
      } else {
        row += 1;
        rowWidth = width;
        if (row > maxRows) {
          return false;
        }
      }
    }

    return true;
  };

  if (fitsWithinMaxRows(itemWidths)) {
    return total;
  }

  for (let count = total - 1; count >= 1; count--) {
    if (
      fitsWithinMaxRows([
        ...itemWidths.slice(0, count),
        overflowBadgeWidth,
      ])
    ) {
      return count;
    }
  }

  return 1;
}

function CreatorSkillsList({
  skills,
  appearance,
}: {
  skills: string[];
  appearance: BiolinkAppearanceConfig | null;
}) {
  const {trans} = useTrans();
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const formattedSkills = useMemo(
    () =>
      skills
        .map(skill => ({key: skill, label: formatSkillLabel(skill)}))
        .filter((item): item is {key: string; label: string} => Boolean(item.label)),
    [skills],
  );
  const [visibleCount, setVisibleCount] = useState(formattedSkills.length);
  const skillsKey = formattedSkills.map(item => item.label).join('\0');
  const fontFamily = appearance?.fontConfig?.family ?? '';
  const containerRadius = resolveBiolinkContainerRadius(appearance);

  useLayoutEffect(() => {
    setVisibleCount(formattedSkills.length);
  }, [skillsKey, formattedSkills.length]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure || formattedSkills.length === 0) return;

    const recompute = () => {
      const containerWidth = container.clientWidth;
      if (containerWidth <= 0) {
        setVisibleCount(formattedSkills.length);
        return;
      }

      const itemEls = Array.from(
        measure.querySelectorAll<HTMLElement>('[data-skill-measure]'),
      );
      const overflowEl = measure.querySelector<HTMLElement>(
        '[data-skill-overflow-measure]',
      );
      if (itemEls.length === 0) return;

      const computedGap = parseFloat(getComputedStyle(measure).columnGap) || 6;
      const itemWidths = itemEls.map(el => el.getBoundingClientRect().width);
      const overflowBadgeWidth =
        overflowEl?.getBoundingClientRect().width ?? 36;

      if (itemWidths.every(w => w <= 0)) {
        setVisibleCount(formattedSkills.length);
        return;
      }

      const nextCount = computeVisibleSkillCount({
        itemWidths,
        overflowBadgeWidth,
        containerWidth,
        gap: computedGap,
        maxRows: 2,
      });
      setVisibleCount(prev => (prev === nextCount ? prev : nextCount));
    };

    recompute();

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(recompute);
      observer.observe(container);
    }

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) recompute();
      });
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [skillsKey, fontFamily, formattedSkills.length]);

  if (formattedSkills.length === 0) return null;

  const shownSkills = formattedSkills.slice(0, visibleCount);
  const hiddenSkills = formattedSkills.slice(visibleCount);

  return (
    <div ref={containerRef} className="relative min-w-0">
      {/* Off-flow measurement strip keeps row calculations accurate without layout thrash. */}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none invisible fixed -top-[9999px] -left-[9999px] flex items-start gap-1.5"
      >
        {formattedSkills.map(item => (
          <Badge
            key={item.key}
            variant="secondary"
            data-skill-measure=""
            className={skillChipClassName}
          >
            {item.label}
          </Badge>
        ))}
        <span
          data-skill-overflow-measure=""
          className={overflowSkillTriggerClassName}
        >
          {`+${Math.max(1, formattedSkills.length - 1)}`}
        </span>
      </div>

      <div
        className="flex flex-wrap gap-1.5"
        data-testid="creator-skills-list"
      >
        {shownSkills.map(item => (
          <Badge key={item.key} variant="secondary" className={skillChipClassName}>
            {item.label}
          </Badge>
        ))}

        {hiddenSkills.length > 0 && (
          <Popover.Root>
            <Popover.Trigger
              type="button"
              className={overflowSkillTriggerClassName}
              aria-label={trans(
                message('Show :count more skills', {
                  values: {count: hiddenSkills.length},
                }),
              )}
            >
              {`+${hiddenSkills.length}`}
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                side="top"
                align="end"
                aria-label={trans(message('Skills'))}
                className={cn(
                  biolinkSurfaceClassName,
                  'w-auto max-w-[min(18rem,calc(100vw-2rem))] gap-2 bg-[var(--biolink-overlay-surface)] p-3 dark:ring-[color:var(--biolink-surface-edge)] motion-reduce:animate-none',
                  containerRadius.className,
                )}
                style={resolveBiolinkPublicAppearanceStyle(appearance)}
              >
                <div className="flex flex-wrap gap-1.5">
                  {hiddenSkills.map(item => (
                    <Badge
                      key={item.key}
                      variant="secondary"
                      className={skillChipClassName}
                    >
                      {item.label}
                    </Badge>
                  ))}
                </div>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
      </div>
    </div>
  );
}

const CreatorCard = memo(function CreatorCard({
  biolink,
  appearance,
  profile,
}: {
  biolink: Biolink;
  appearance: BiolinkAppearanceConfig | null;
  profile: CreatorProfileConfig;
}) {
  const {trans} = useTrans();
  const socialLinks = Object.entries(profile.social_links).filter(
    ([, value]) => value,
  );
  const visibleSkills = profile.skills.slice(0, 8);
  const visibleSocialLinks = socialLinks;
  const nativeMessagingEnabled =
    (biolink as Biolink & {native_messaging_enabled?: boolean})
      .native_messaging_enabled === true &&
    profile.allow_customer_messages !== false;
  // The API normally returns a boolean; never treat a string "false" as verified.
  const isVerified =
    biolink.is_verified === true ||
    biolink.is_verified === 'true' ||
    biolink.is_verified === '1';
  const buttonAppearance = useMemo(
    () => resolveBiolinkButtonAppearance(appearance),
    [appearance],
  );
  const containerRadius = resolveBiolinkContainerRadius(appearance);
  return (
    <Card.Root
      className={cn(
        biolinkSurfaceClassName,
        'gap-0 py-0',
        '@4xl:sticky @4xl:top-8',
        containerRadius.className,
      )}
    >
      <div
        className={cn(
          'relative aspect-[3/1] w-full shrink-0 overflow-hidden rounded-t-[inherit]',
          !profile.cover_url &&
            'bg-[var(--biolink-surface-muted)] bg-linear-to-br from-[var(--biolink-surface-muted)] to-[var(--biolink-surface-strong)]',
        )}
      >
        {profile.cover_url && (
          <img
            className="absolute -inset-px block size-[calc(100%_+_2px)] max-w-none object-cover object-center"
            src={profile.cover_url}
            alt=""
            fetchPriority="high"
            decoding="async"
          />
        )}
        {profile.available_for_work && (
          <Badge
            variant="positive"
            className="absolute end-2.5 top-2.5 z-10 h-auto max-w-[calc(100%-1.25rem)] gap-1 rounded-badge border-positive/20 bg-[var(--biolink-surface-strong)] px-2.5 py-1 text-xs leading-tight font-semibold text-[var(--biolink-text)] whitespace-normal [overflow-wrap:anywhere] backdrop-blur-md backdrop-saturate-150 sm:end-3 sm:top-3"
          >
            <span
              data-slot="status-indicator"
              aria-hidden="true"
              className="relative flex size-1.5 shrink-0"
            >
              <span className="relative size-1.5 rounded-full bg-[var(--biolink-positive,var(--color-positive))]" />
            </span>
            <Trans message="Available for work" />
          </Badge>
        )}
      </div>

      <Card.Content className="px-4 pb-4 sm:px-5 sm:pb-5">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-3 sm:gap-4">
          <div className="relative z-10 -mt-10 size-22 shrink-0 rounded-[var(--biolink-avatar-radius)] ring-2 ring-[var(--biolink-surface-strong)]">
            <Avatar.Root className={cn(biolinkAvatarClassName, 'size-full')}>
              <Avatar.Image
                src={profile.avatar_url}
                alt={profile.display_name}
                fetchPriority="high"
                decoding="async"
              />
              <Avatar.ColorFallback className="bg-[var(--biolink-accent)]! text-[var(--biolink-accent-foreground)]!">
                {profile.display_name}
              </Avatar.ColorFallback>
            </Avatar.Root>
          </div>

          {/* Name + verified check + title baseline with the avatar foot; wrap instead of
              truncating mid-word so titles like "Architect" stay readable. */}
          <div className="flex min-w-0 flex-col justify-end gap-1 pb-0.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <h1 className="min-w-0 text-xl leading-snug font-semibold tracking-tight text-pretty text-[var(--biolink-text)] sm:text-2xl">
                <span className="line-clamp-2 break-words [overflow-wrap:anywhere]">
                  {profile.display_name}
                </span>
              </h1>
              {isVerified && (
                <span
                  role="img"
                  aria-label={trans(message('Verified creator'))}
                  className="inline-flex size-4.5 shrink-0 items-center justify-center sm:size-5"
                >
                  <BadgeCheckIcon
                    className="size-full fill-[var(--biolink-accent)] text-[var(--biolink-accent-foreground)]"
                    aria-hidden="true"
                  />
                </span>
              )}
            </div>
            {(profile.profile_title || profile.headline) && (
              <p className="line-clamp-2 text-sm leading-snug [overflow-wrap:anywhere] text-pretty text-[var(--biolink-muted-text)]">
                {profile.profile_title || profile.headline}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-4">
          <div className="flex flex-wrap items-start gap-2">
            <CreatorFollowAction
              storeId={Number(biolink.id)}
              creatorName={profile.display_name}
              creatorUserId={biolink.user?.id}
              followersCount={
                (biolink as Biolink & {followers_count?: number})
                  .followers_count ?? 0
              }
              isFollowing={
                (biolink as Biolink & {is_following?: boolean}).is_following ===
                true
              }
              className={cn(buttonAppearance.className, 'h-10 min-w-28 gap-2')}
              style={buttonAppearance.style}
            />
            {nativeMessagingEnabled && (
              <MessagingContactAction
                storeId={Number(biolink.id)}
                creatorName={profile.display_name}
                buttonClassName={cn(buttonAppearance.className, 'size-10 p-0')}
                buttonStyle={buttonAppearance.style}
                availableForWork={profile.available_for_work}
                iconOnly
              />
            )}
          </div>

          {profile.bio && (
            <p
              className="text-base leading-relaxed [overflow-wrap:anywhere] break-words text-[var(--biolink-muted-text)]"
            >
              {profile.bio}
            </p>
          )}

          {visibleSkills.length > 0 && (
            <CreatorSkillsList
              skills={visibleSkills}
              appearance={appearance}
            />
          )}

          {visibleSocialLinks.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {visibleSocialLinks.map(([type, value]) => {
                const social = SocialsList[type as SocialsType];
                if (!social || !value) return null;
                return (
                  <LinkButton
                    key={type}
                    to={buildSocialUrl(type as SocialsType, value)}
                    target="_blank"
                    rel="noreferrer"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={trans(social.name) || type}
                    className={cn(
                      buttonAppearance.className,
                      'pointer-coarse:min-h-11 pointer-coarse:min-w-11',
                    )}
                    style={buttonAppearance.style}
                  >
                    {social.icon}
                  </LinkButton>
                );
              })}
            </div>
          )}

          <div className="flex justify-center pt-1">
            <CreatorBranding appearance={appearance} />
          </div>
        </div>
      </Card.Content>
    </Card.Root>
  );
});

function ShopSection({
  widget,
  biolink,
  appearance,
  showHeading = true,
  reuseCatalog = false,
}: {
  widget: BiolinkWidget;
  biolink: Biolink;
  appearance: BiolinkAppearanceConfig | null;
  showHeading?: boolean;
  reuseCatalog?: boolean;
}) {
  return (
    <ShopWidgetRenderer
      widget={widget}
      variant="biolinkPage"
      biolink={biolink}
      appearance={appearance}
      titleOverride={<Trans message="Products" />}
      showHeading={showHeading}
      reuseCatalog={reuseCatalog}
    />
  );
}

function CreatorProfileContent({
  profile,
  shopWidget,
  biolink,
  appearance,
}: {
  profile: CreatorProfileConfig;
  shopWidget?: BiolinkWidget;
  biolink: Biolink;
  appearance: BiolinkAppearanceConfig | null;
}) {
  const configuredProductIds = Array.isArray(shopWidget?.config?.product_ids)
    ? shopWidget.config.product_ids
    : [];
  const hasProducts =
    !!shopWidget &&
    (typeof biolink.public_item_count === 'number'
      ? biolink.public_item_count > 0
      : configuredProductIds.length > 0);
  const hasServices = serviceCount(biolink) > 0;
  const hasAbout = hasVisibleAbout(profile.about_html);

  if (!hasProducts && !hasServices && !hasAbout) return null;

  const sections: {id: string; label: ReactNode; content: ReactNode}[] = [];

  if (hasProducts && shopWidget) {
    sections.push({
      id: 'products',
      label: <Trans message="Products" />,
      content: (
        <ShopSection
          widget={shopWidget}
          biolink={biolink}
          appearance={appearance}
          showHeading={false}
        />
      ),
    });
  }

  if (hasServices) {
    sections.push({
      id: 'services',
      label: <Trans message="Services" />,
      content: (
        <ServicesSection
          biolink={biolink}
          appearance={appearance}
          showHeading={false}
        />
      ),
    });
  }

  if (hasAbout) {
    sections.push({
      id: 'about',
      label: <Trans message="About" />,
      content: (
        <AboutSection
          profile={profile}
          appearance={appearance}
          showHeading={false}
        />
      ),
    });
  }

  if (sections.length > 1) {
    const requested = requestedSection();
    const defaultTab = sections.some(section => section.id === requested)
      ? requested!
      : sections[0].id;

    return (
      // The strip, panels and card frame live in StoreFront: the strip
      // sticks to the top of the viewport (opaque, repainting the page
      // background), the card scrolls behind it and hides exactly at the
      // tab line, and the page keeps the one scrollbar (StoreFront resets
      // scroll to top on tab switches).
      <StoreFront
        appearance={appearance}
        defaultTab={defaultTab}
        tabs={sections}
      />
    );
  }

  if (hasProducts && shopWidget) {
    return (
      <ShopSection
        widget={shopWidget}
        biolink={biolink}
        appearance={appearance}
      />
    );
  }

  if (hasServices) {
    return <ServicesSection biolink={biolink} appearance={appearance} />;
  }

  return <AboutSection profile={profile} appearance={appearance} />;
}

function AboutSection({
  profile,
  appearance,
  showHeading = true,
}: {
  profile: CreatorProfileConfig;
  appearance: BiolinkAppearanceConfig | null;
  /** False inside the tab panel: the active tab already names the section. */
  showHeading?: boolean;
}) {
  const containerRadius = resolveBiolinkContainerRadius(appearance);

  return (
    <Card.Root
      className={cn(
        biolinkSurfaceClassName,
        'min-w-0 gap-0 p-5 pb-6',
        containerRadius.className,
      )}
    >
      {(showHeading || profile.profile_title) && (
        <div className="mb-4">
          {showHeading && (
            <h2 className="font-semibold text-xl">
              <Trans message="About" />
            </h2>
          )}
          {profile.profile_title && (
            <p
              className={cn(
                'text-sm font-medium text-[var(--biolink-text)]',
                showHeading && 'mt-1',
              )}
            >
              {profile.profile_title}
            </p>
          )}
        </div>
      )}
      <div
        // Spacing and type scale live in store-front.css (.about-prose);
        // colors and decoration stay token utilities here.
        className="about-prose text-start break-words text-[var(--biolink-muted-text)] [&_a]:font-medium [&_a]:text-[var(--biolink-text)] [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:border-s-2 [&_blockquote]:border-[var(--biolink-border)] [&_blockquote]:ps-4 [&_h2]:font-semibold [&_h2]:text-balance [&_h2]:text-[var(--biolink-text)] [&_h3]:font-semibold [&_h3]:text-balance [&_h3]:text-[var(--biolink-text)] [&_h4]:font-semibold [&_h4]:text-[var(--biolink-text)] [&_hr]:border-[var(--biolink-border)] [&_li::marker]:text-[var(--biolink-muted-text)] [&_ol]:list-decimal [&_strong]:font-semibold [&_strong]:text-[var(--biolink-text)] [&_ul]:list-disc"
        dangerouslySetInnerHTML={{
          __html: renderAboutHtml(profile.about_html),
        }}
      />
    </Card.Root>
  );
}

/**
 * The public storefront resource exposes this count, but the generated
 * Biolink schema is refreshed separately from backend-only fields.
 */
function serviceCount(biolink: Biolink): number {
  return (
    (biolink as Biolink & {public_service_count?: number})
      .public_service_count ?? 0
  );
}

function hasVisibleAbout(aboutHtml: string): boolean {
  return (
    aboutHtml
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .trim().length > 0
  );
}

function CreatorBranding({
  appearance,
}: {
  appearance: BiolinkAppearanceConfig | null;
}) {
  const {branding, biolink} = useSettings();
  const {trans} = useTrans();
  const isDarkMode = useIsDarkMode();
  const useLightLogo = shouldUseLightBiolinkLogo(appearance, isDarkMode);
  // Small cut files: this lockup renders at h-4.5 (18px, <=24px rule).
  const src =
    biolink?.branding_img ||
    (useLightLogo
      ? branding.logo_light_mobile || branding.logo_light
      : branding.logo_dark_mobile || branding.logo_dark);

  if (!src || appearance?.hideBranding) return null;

  return (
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
  );
}

function buildSocialUrl(type: SocialsType, value: string): string {
  if (!value || isAbsoluteUrl(value)) return value;
  if (type === SocialsType.Twitter) {
    return `https://x.com/${value.replace('@', '')}`;
  }
  if (type === SocialsType.Instagram) {
    return `https://instagram.com/${value.replace('@', '')}`;
  }
  if (type === SocialsType.Tiktok) {
    return `https://tiktok.com/${value.startsWith('@') ? value : `@${value}`}`;
  }
  if (type === SocialsType.Mail) return `mailto:${value}`;
  if (type === SocialsType.Whatsapp) {
    return `https://api.whatsapp.com/send?phone=${value}`;
  }
  return value;
}
