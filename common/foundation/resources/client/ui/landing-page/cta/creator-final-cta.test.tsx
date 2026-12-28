import {CreatorFinalCta} from '@common/ui/landing-page/cta/creator-final-cta';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, it, vi} from 'vitest';

vi.mock('@common/ui/landing-page/hero/creator-storefront-preview', () => ({
  CreatorStorefrontPreview: () => <span>Default preview</span>,
}));
vi.mock('@common/ui/landing-page/hero/shared', () => ({Buttons: () => <button>Start</button>}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));
vi.mock('@ui/utils/urls/get-asset-url', () => ({getAssetUrl: (src: string) => '/assets/' + src}));

it('keeps the fade and uses the uploaded artwork dimensions', () => {
  const html = renderToStaticMarkup(<CreatorFinalCta config={{
    name: 'cta-simple-centered',
    title: 'Start selling',
    description: 'Open a store',
    showcaseImage: {src: 'store.webp', width: 800, height: 480},
  }} />);
  expect(html).toContain('creator-showcase-final-frame');
  expect(html).toContain('/assets/store.webp');
  expect(html).toContain('width="800"');
  expect(html).toContain('height="480"');
  expect(html).toContain('loading="lazy"');
  expect(html).not.toContain('Default preview');
});

it.each([undefined, {src: ''}])('restores the default after removal (%j)', showcaseImage => {
  const html = renderToStaticMarkup(<CreatorFinalCta config={{
    name: 'cta-simple-centered', showcaseImage,
  }} />);
  expect(html).toContain('Default preview');
  expect(html).not.toContain('<img');
});
