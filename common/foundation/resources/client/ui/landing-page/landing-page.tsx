import {AdHost} from '@common/admin/ads/ad-host';
import {useSettingsPreviewMode} from '@common/admin/settings/preview/use-settings-preview-mode';
import {DefaultMetaTags} from '@common/seo/default-meta-tags';
import {CreatorStories} from '@common/ui/landing-page/creator-stories/creator-stories';
import {CtaSimpleCentered} from '@common/ui/landing-page/cta/cta-simple-centered';
import {CreatorFinalCta} from '@common/ui/landing-page/cta/creator-final-cta';
import {LandingPageFaq} from '@common/ui/landing-page/faq/landing-page-faq';
import {FeatureWithScreenshot} from '@common/ui/landing-page/features/feature-with-screenshot';
import FeaturesGrid from '@common/ui/landing-page/features/features-grid';
import {CreatorJourneyShowcase} from '@common/ui/landing-page/features/creator-journey-showcase';
import {LandingPageFooter} from '@common/ui/landing-page/footer/landing-page-footer';
import {HeroSimpleCentered} from '@common/ui/landing-page/hero/hero-simple-centered';
import {HeroSplitWithScreenshot} from '@common/ui/landing-page/hero/hero-split-with-screenshot';
import {HeroWithBackgroundImage} from '@common/ui/landing-page/hero/hero-with-background-image';
import {SectionConfig} from '@common/ui/landing-page/landing-page-config';
import {LandingPageContext} from '@common/ui/landing-page/landing-page-context';
import {LandingPagePricing} from '@common/ui/landing-page/pricing/landing-page-pricing';
import {Header} from '@common/ui/landing-page/header/header';
import {homepageNavigationAnchors} from '@common/ui/landing-page/header/linket-nav-links';
import {useSettings} from '@ui/settings/use-settings';
import {use} from 'react';
import {Fragment} from 'react/jsx-runtime';

export function LandingPage() {
  const isPreview = useSettingsPreviewMode().isInsideSettingsPreview;
  const {landingPage} = useSettings();
  const {sections: contextSections, adSlotAfterHero, afterSections} = use(LandingPageContext);

  // in landing page editor we'll be editing section config in settings, so we need
  // to use that instead of landing page data query to get live preview updates
  const sections =
    isPreview && landingPage?.sections ? landingPage.sections : contextSections;
  const showcase = sections[0]?.name === 'hero-split-with-screenshot'
    && sections[0].presentation === 'creator'
    && sections[0].showStorefrontPreview === true
    && sections[0].showcaseLayout === true;

  const heroAdSlotIndex = adSlotAfterHero
    ? sections.findIndex(s => s.name.startsWith('hero-'))
    : null;

  const anchors = buildSectionAnchors(sections);
  const renderedSections = sections.map((section, index) => (
    <Fragment key={index}>
      <div id={anchors[index]} data-showcase-section={showcase ? section.name : undefined}
        className={showcase && section.name === 'footer' ? 'dark' : undefined}>
        <Section config={section} index={index} showcase={showcase} />
      </div>
      {heroAdSlotIndex === index && adSlotAfterHero && (
        <AdHost slot={adSlotAfterHero} className="px-8" />
      )}
    </Fragment>
  ));

  return (
    <div data-landing-design={showcase ? 'creator-showcase' : undefined}>
      <Header />
      <DefaultMetaTags />
      <main>
        {renderedSections.filter((_, index) => sections[index].name !== 'footer')}
        {afterSections}
      </main>
      {renderedSections.filter((_, index) => sections[index].name === 'footer')}
    </div>
  );
}

// Public navigation targets use stable semantic ids even if section titles
// are edited. Other section anchors retain their existing title-based ids.
function buildSectionAnchors(sections: SectionConfig[]): (string | undefined)[] {
  const seen = new Set<string>();

  return sections.map(section => {
    // The pricing section renders its own `pricing-section` id, which the hero
    // CTA already targets.
    if (section.name === 'pricing') return undefined;

    const {title, badge, name} = section as SectionConfig & {
      title?: string;
      badge?: string;
    };
    const stableAnchor =
      section.name === 'creator-stories'
        ? homepageNavigationAnchors.stories
        : section.name === 'features-grid' && section.presentation === 'journey'
          ? homepageNavigationAnchors.journey
          : undefined;
    const slug = stableAnchor ?? slugifySectionTitle(title || badge || name);
    if (!slug) return undefined;

    let anchor = slug;
    let suffix = 1;
    while (seen.has(anchor)) {
      anchor = `${slug}-${++suffix}`;
    }
    seen.add(anchor);
    return anchor;
  });
}

function slugifySectionTitle(value: string) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

type SectionProps = {
  config: SectionConfig;
  index: number;
  showcase?: boolean;
};
function Section({config, index, showcase}: SectionProps) {
  const {sectionRenderers} = use(LandingPageContext);
  switch (config.name) {
    case 'hero-split-with-screenshot':
      return <HeroSplitWithScreenshot config={config} />;
    case 'hero-with-background-image':
      return <HeroWithBackgroundImage config={config} />;
    case 'hero-simple-centered':
      return <HeroSimpleCentered config={config} />;
    case 'feature-with-screenshot':
      return <FeatureWithScreenshot config={config} showcase={showcase} />;
    case 'features-grid':
      if (showcase && config.presentation === 'journey') return <CreatorJourneyShowcase config={config} />;
      return <FeaturesGrid config={config} showcase={showcase} />;
    case 'creator-stories':
      return <CreatorStories config={config} />;
    case 'faq':
      return <LandingPageFaq config={config} showcase={showcase} />;
    case 'cta-simple-centered':
      if (showcase && config.presentation === 'starfield') return <CreatorFinalCta config={config} />;
      return <CtaSimpleCentered config={config} />;
    case 'pricing':
      return <LandingPagePricing config={config} />;
    case 'footer':
      return <LandingPageFooter config={config} showcase={showcase} />;
    default: {
      const Renderer = sectionRenderers?.[(config as any).name];
      if (!Renderer) {
        return null;
      }
      return <Renderer config={config} index={index} />;
    }
  }
}
