import {LandingPageContext} from './landing-page-context';
import {LandingPage} from './landing-page';
import type {SectionConfig} from './landing-page-config';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, it, vi} from 'vitest';

const state = vi.hoisted(() => ({preview: false, sections: [] as SectionConfig[]}));
vi.mock('@common/admin/settings/preview/use-settings-preview-mode', () => ({
  useSettingsPreviewMode: () => ({isInsideSettingsPreview: state.preview}),
}));
vi.mock('@ui/settings/use-settings', () => ({useSettings: () => ({landingPage: {sections: state.sections}})}));
vi.mock('@common/seo/default-meta-tags', () => ({DefaultMetaTags: () => null}));
vi.mock('@common/admin/ads/ad-host', () => ({AdHost: () => <aside>Ad slot</aside>}));
vi.mock('@common/ui/landing-page/header/header', () => ({Header: () => <header>Header</header>}));
vi.mock('@common/ui/landing-page/hero/hero-split-with-screenshot', () => ({HeroSplitWithScreenshot: () => <h1>Creator hero</h1>}));
vi.mock('@common/ui/landing-page/hero/hero-simple-centered', () => ({HeroSimpleCentered: () => <h1>Simple hero</h1>}));
vi.mock('@common/ui/landing-page/hero/hero-with-background-image', () => ({HeroWithBackgroundImage: () => <h1>Image hero</h1>}));
vi.mock('@common/ui/landing-page/features/feature-with-screenshot', () => ({
  FeatureWithScreenshot: ({showcase}: {showcase: boolean}) => <div>Feature showcase {String(showcase)}</div>,
}));
vi.mock('@common/ui/landing-page/features/features-grid', () => ({default: ({showcase}: {showcase: boolean}) => <div>Feature grid {String(showcase)}</div>}));
vi.mock('@common/ui/landing-page/features/creator-journey-showcase', () => ({CreatorJourneyShowcase: () => <div>Journey showcase</div>}));
vi.mock('@common/ui/landing-page/creator-stories/creator-stories', () => ({CreatorStories: () => <div>Stories</div>}));
vi.mock('@common/ui/landing-page/faq/landing-page-faq', () => ({LandingPageFaq: () => <div>FAQ</div>}));
vi.mock('@common/ui/landing-page/cta/cta-simple-centered', () => ({CtaSimpleCentered: () => <div>Standard CTA</div>}));
vi.mock('@common/ui/landing-page/cta/creator-final-cta', () => ({CreatorFinalCta: () => <div>Creator CTA</div>}));
vi.mock('@common/ui/landing-page/pricing/landing-page-pricing', () => ({LandingPagePricing: () => <div>Pricing</div>}));
vi.mock('@common/ui/landing-page/footer/landing-page-footer', () => ({LandingPageFooter: () => <footer>Footer</footer>}));

function renderPage(sections: SectionConfig[]) {
  return renderToStaticMarkup(<LandingPageContext.Provider value={{defaultIcons: {}, sections}}>
    <LandingPage />
  </LandingPageContext.Provider>);
}

it('selects the creator showcase and keeps stable section anchors and footer order', () => {
  const sections = [
    {name: 'hero-split-with-screenshot', presentation: 'creator', showStorefrontPreview: true, showcaseLayout: true, title: 'Home'},
    {name: 'features-grid', presentation: 'journey', title: 'Journey'},
    {name: 'feature-with-screenshot', title: 'Café'},
    {name: 'feature-with-screenshot', title: 'Cafe'},
    {name: 'cta-simple-centered', presentation: 'starfield', title: 'Start'},
    {name: 'features-grid', title: 'Business tools'},
    {name: 'pricing'},
    {name: 'footer'},
  ] as unknown as SectionConfig[];
  const html = renderPage(sections);
  expect(html).toContain('data-landing-design="creator-showcase"');
  expect(html).toContain('Journey showcase');
  expect(html).toContain('Feature grid true');
  expect(html).toContain('Feature showcase true');
  expect(html).toContain('Creator CTA');
  expect(html).toContain('id="cafe"');
  expect(html).toContain('id="cafe-2"');
  expect(html.indexOf('<footer>')).toBeGreaterThan(html.indexOf('</main>'));
});

it('keeps standard sections and uses the editor sections in preview mode', () => {
  state.preview = true;
  state.sections = [{name: 'cta-simple-centered', title: 'Start'}] as SectionConfig[];
  try {
    const html = renderPage([]);
    expect(html).toContain('Standard CTA');
    expect(html).not.toContain('data-landing-design');
  } finally {
    state.preview = false;
    state.sections = [];
  }
});

it('renders extension sections when a renderer is registered', () => {
  const sections = [{name: 'custom'}, {name: 'unknown'}] as unknown as SectionConfig[];
  const html = renderToStaticMarkup(
    <LandingPageContext.Provider value={{
      defaultIcons: {}, sections,
      sectionRenderers: {custom: ({index}) => <div>Custom section {index}</div>},
    }}>
      <LandingPage />
    </LandingPageContext.Provider>,
  );
  expect(html).toContain('Custom section 0');
});
