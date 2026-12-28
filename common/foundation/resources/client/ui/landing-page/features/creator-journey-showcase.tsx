import {useMediaQuery} from '@ui/utils/hooks/use-media-query';
import {getAssetUrl} from '@ui/utils/urls/get-asset-url';
import type {FeaturesGridConfig} from '@common/ui/landing-page/features/features-grid';
import {Trans} from '@ui/i18n/trans';
import {Tabs} from '@shadcn/tabs/tabs';

export function CreatorJourneyShowcase({config}: {config: FeaturesGridConfig}) {
  const wide = useMediaQuery('(min-width: 761px)');
  const features = config.features ?? [];
  return (
    <section className="creator-showcase-journey" aria-label={config.title}>
      <div className="creator-showcase-heading">
        {config.badge ? <p className="creator-showcase-eyebrow"><Trans message={config.badge} /></p> : null}
        {config.title ? <h2><Trans message={config.title} /></h2> : null}
        {config.description ? <p><Trans message={config.description} /></p> : null}
      </div>
      {features.length ? <Tabs.Root orientation={wide ? 'vertical' : 'horizontal'} defaultValue={0} className="creator-showcase-tab-root">
        <Tabs.List activateOnFocus indicatorClass="hidden" className="creator-showcase-tabs" aria-label={config.badge || config.title}>
          {features.map((feature, index) => (
            <Tabs.Tab key={feature.title} value={index}>
              <span className="creator-step-index" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <Trans message={feature.title} />
            </Tabs.Tab>
          ))}
        </Tabs.List>
        {features.map((feature, index) => <Tabs.Panel key={feature.title} value={index} className="creator-showcase-tab-panel">
          <p><Trans message={feature.description} /></p>
          {feature.image?.src ? (
            <div className="creator-showcase-tab-art">
              <figure className="creator-journey-artwork">
                <img
                  src={getAssetUrl(feature.image.src)}
                  alt=""
                  width={feature.image.width}
                  height={feature.image.height}
                  loading="lazy"
                  decoding="async"
                />
              </figure>
            </div>
          ) : null}
        </Tabs.Panel>)}
      </Tabs.Root> : null}
    </section>
  );
}
