import {CreatorFinalCta} from '@common/ui/landing-page/cta/creator-final-cta';
import {CreatorProcessArtwork} from '@common/ui/landing-page/features/creator-process-artwork';
import FeaturesGrid from '@common/ui/landing-page/features/features-grid';
import {CreatorStorefrontPreview} from '@common/ui/landing-page/hero/creator-storefront-preview';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, it, vi} from 'vitest';

vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));
vi.mock('@shadcn/button/button', () => ({
  LinkButton: ({to, children}: {to: string; children: React.ReactNode}) => <a href={to}>{children}</a>,
}));
vi.mock('@common/ui/landing-page/config-icon', () => ({
  ConfigIcon: () => <span data-slot="test-icon" />,
}));

it('renders the featured storefront and the expanded product grid', () => {
  const hero = renderToStaticMarkup(<CreatorStorefrontPreview />);
  const grid = renderToStaticMarkup(<CreatorStorefrontPreview variant="grid" />);
  expect(hero).toContain('Mela Studio on Linket');
  expect(hero).toContain('Brand Design Handbook');
  expect(hero).toContain('Visual Identity Course');
  expect(hero).toContain('Social Template Kit');
  expect(hero).not.toContain('Creative Workbook');
  expect(grid).toContain('linket-showcase-handbook.jpg');
  expect(grid).toContain('linket-showcase-social.jpg');
  expect(grid).toContain('linket-showcase-course.jpg');
  expect(grid).toContain('https://linket.agrigebeya.com/noavcth7/products/36');
});

it('renders both process illustrations with a clear example label', () => {
  const share = renderToStaticMarkup(<CreatorProcessArtwork variant="share" />);
  const checkout = renderToStaticMarkup(<CreatorProcessArtwork variant="checkout" />);
  expect(share).toContain('Storefront link');
  expect(share).toContain('link.et/mela-studio');
  expect(checkout).toContain('Payment confirmed');
  expect(checkout).toContain('Download available');
  expect(share).toContain('Illustrative Linket experience');
  expect(checkout).toContain('Illustrative Linket experience');
});

it('renders the final call to action with its configured destination', () => {
  const html = renderToStaticMarkup(<CreatorFinalCta config={{
    name: 'cta-simple-centered', title: 'Open your storefront', description: 'Start selling.',
    buttons: [{id: 'register', order: 0, label: 'Create your storefront', action: '/register', variant: 'default', color: 'primary', type: 'route'}],
  }} />);
  expect(html).toContain('Open your storefront');
  expect(html).toContain('href="/register"');
  expect(html).toContain('Create your storefront');
  expect(renderToStaticMarkup(<CreatorFinalCta config={{name: 'cta-simple-centered'}} />)).not.toContain('creator-showcase-actions');
});

it('renders catalog and journey cards with and without artwork', () => {
  const features = [
    {title: 'With image', description: 'Image card', image: {src: '/cover.svg'}},
    {title: 'With icon', description: 'Icon card', icon: 'brand'},
    {title: 'Text only', description: 'Plain card'},
  ];
  const catalog = renderToStaticMarkup(<FeaturesGrid config={{name: 'features-grid', presentation: 'catalog', features}} />);
  const journey = renderToStaticMarkup(<FeaturesGrid config={{name: 'features-grid', presentation: 'journey', features}} />);
  expect(catalog).toContain('/cover.svg');
  expect(catalog).toContain('data-slot="test-icon"');
  expect(catalog).toContain('Text only');
  expect(journey).toContain('<ol');
  expect(journey).toContain('/cover.svg');
  expect(journey).toContain('Plain card');
});
