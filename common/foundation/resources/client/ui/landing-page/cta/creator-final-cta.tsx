import {getAssetUrl} from '@ui/utils/urls/get-asset-url';
import {CtaSimpleCenteredConfig} from '@common/ui/landing-page/cta/cta-simple-centered';
import {CreatorStorefrontPreview} from '@common/ui/landing-page/hero/creator-storefront-preview';
import {Buttons} from '@common/ui/landing-page/hero/shared';
import {Trans} from '@ui/i18n/trans';

export function CreatorFinalCta({config}: {config: CtaSimpleCenteredConfig}) {
  return (
    <section className="creator-showcase-final">
      <div className="creator-showcase-final-frame" aria-hidden="true" inert>
        {config.showcaseImage?.src ? (
          <img
            className="block h-auto w-full"
            src={getAssetUrl(config.showcaseImage.src)}
            width={config.showcaseImage.width}
            height={config.showcaseImage.height}
            alt=""
            loading="lazy"
            decoding="async"
          />
        ) : (
          <CreatorStorefrontPreview />
        )}
      </div>
      <div className="creator-showcase-heading">
        {config.title ? <h2><Trans message={config.title} /></h2> : null}
        {config.description ? <p><Trans message={config.description} /></p> : null}
        {config.buttons?.length ? <Buttons buttons={config.buttons} className="creator-showcase-actions" /> : null}
      </div>
    </section>
  );
}
