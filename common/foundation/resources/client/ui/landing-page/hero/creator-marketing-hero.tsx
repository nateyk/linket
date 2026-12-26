import {CreatorScreenshotFrame} from '@common/ui/landing-page/hero/creator-screenshot-frame';
import {CreatorStorefrontPreview} from '@common/ui/landing-page/hero/creator-storefront-preview';
import type {HeroSplitWithScreenshotConfig} from '@common/ui/landing-page/hero/hero-split-with-screenshot';
import {Buttons} from '@common/ui/landing-page/hero/shared';
import {LandingPageContext} from '@common/ui/landing-page/landing-page-context';
import {Trans} from '@ui/i18n/trans';
import {useContext} from 'react';

// Adapted from Ruixen UI's Structured Hero Section (MIT).
// https://ruixen.com/docs/components/structured-hero-section
// License and attribution are in third-party-notices/ruixen-ui.txt.
export function CreatorMarketingHero({config}: {config: HeroSplitWithScreenshotConfig}) {
  const {heroSearchBarSlot} = useContext(LandingPageContext);
  const SearchBar = config.showSearchBarSlot ? heroSearchBarSlot : null;
  return (
    <section className="creator-showcase-hero">
      <div className="creator-showcase-hero-copy">
        {config.badge ? <p className="creator-showcase-badge"><Trans message={config.badge} /></p> : null}
        {config.title ? <h1><Trans message={config.title} /></h1> : null}
        {config.description ? <p className="creator-showcase-lead"><Trans message={config.description} /></p> : null}
        {SearchBar && !config.buttons?.length ? <SearchBar background="bg-background" config={config} /> : null}
        {config.buttons?.length ? <Buttons buttons={config.buttons} className="creator-showcase-actions" /> : null}
        <p className="creator-showcase-caption"><Trans message="Digital products · Courses · Services" /></p>
      </div>
      <div className="creator-showcase-hero-frame">
        {config.showcaseImage?.src ? (
          <CreatorScreenshotFrame image={config.showcaseImage} alt={config.imageAlt} eager />
        ) : (
          <CreatorStorefrontPreview />
        )}
      </div>
    </section>
  );
}
