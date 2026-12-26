import {CreatorStorefrontPreview} from '@common/ui/landing-page/hero/creator-storefront-preview';
import {CreatorProcessArtwork} from '@common/ui/landing-page/features/creator-process-artwork';
import type {FeaturesGridConfig} from '@common/ui/landing-page/features/features-grid';
import {Trans} from '@ui/i18n/trans';
import {getAssetUrl} from '@ui/utils/urls/get-asset-url';
import {Tabs} from '@shadcn/tabs/tabs';

export function CreatorJourneyShowcase({config}: {config: FeaturesGridConfig}) {
  const features = config.features ?? [];
  return (
    <section className="creator-showcase-journey" aria-label={config.title}>
      <div className="creator-showcase-heading">
        {config.badge ? <p className="creator-showcase-eyebrow"><Trans message={config.badge} /></p> : null}
        {config.title ? <h2><Trans message={config.title} /></h2> : null}
        {config.description ? <p><Trans message={config.description} /></p> : null}
      </div>
      {features.length ? <Tabs.Root defaultValue={0} className="creator-showcase-tab-root">
        <Tabs.List activateOnFocus indicatorClass="hidden" className="creator-showcase-tabs" aria-label={config.badge || config.title}>
          {features.map((feature, index) => (
            <Tabs.Tab key={feature.title} value={index}>
              <Trans message={feature.title} />
            </Tabs.Tab>
          ))}
        </Tabs.List>
        {features.map((feature, index) => <Tabs.Panel key={feature.title} value={index} className="creator-showcase-tab-panel">
          <h3><Trans message={feature.title} /></h3>
          <p><Trans message={feature.description} /></p>
          <div className="creator-showcase-tab-art">
            {feature.image?.src === 'images/landing/creator-storefront.svg' ? <CreatorStorefrontPreview />
              : feature.image?.src === 'images/landing/creator-hero.svg' ? <CreatorProcessArtwork variant="share" />
              : feature.image?.src === 'images/landing/creator-checkout.svg' ? <CreatorProcessArtwork variant="checkout" />
              : feature.image?.src ? <img src={getAssetUrl(feature.image.src)} alt="" width={feature.image.width} height={feature.image.height} loading="lazy" /> : null}
          </div>
        </Tabs.Panel>)}
      </Tabs.Root> : null}
    </section>
  );
}
