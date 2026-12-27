import type {LandingPageImageConfig} from '@common/ui/landing-page/landing-page-config';
import {Trans} from '@ui/i18n/trans';
import {getAssetUrl} from '@ui/utils/urls/get-asset-url';

export function CreatorScreenshotFrame({
  image,
  alt,
  eager = false,
}: {
  image: LandingPageImageConfig;
  alt?: string;
  eager?: boolean;
}) {
  return (
    <figure className="creator-hero-mat">
      <img
        src={getAssetUrl(image.src)}
        alt={alt?.trim() || 'Linket storefront preview'}
        width={image.width}
        height={image.height}
        fetchPriority={eager ? 'high' : undefined}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
      />
      <figcaption><Trans message="Storefront preview" /></figcaption>
    </figure>
  );
}
