import {CreatorJourneyShowcase} from '@common/ui/landing-page/features/creator-journey-showcase';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, it, vi} from 'vitest';

const viewport = vi.hoisted(() => ({wide: false}));
vi.mock('@ui/utils/hooks/use-media-query', () => ({
  useMediaQuery: () => viewport.wide,
}));

vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));

it.each([false, true])('renders the journey for wide viewport %s', wide => {
  viewport.wide = wide;
  const html = renderToStaticMarkup(<CreatorJourneyShowcase config={{
    name: 'features-grid', presentation: 'journey', title: 'How it works',
    features: [
      {title: 'Publish', description: 'Add an offer.', image: {src: '/uploads/storefront.png', width: 1920, height: 1298}},
      {title: 'Share', description: 'Share your link.'},
    ],
  }} />);
  expect(html).toContain('role="tablist"');
  expect(html).toContain(wide ? 'data-orientation="vertical"' : 'data-orientation="horizontal"');
  expect(html).toContain('aria-selected="true"');
  expect(html).toContain('role="tabpanel"');
  expect(html).toContain('Add an offer.');
  expect(html).toContain('Share');
  expect(html).toContain('creator-step-index');
  expect(html).not.toContain('<h3>Publish</h3>');
  expect(html).toContain('creator-journey-artwork');
  expect(html).toContain('/uploads/storefront.png');
  expect(html).not.toContain('link.et/selamstudio');
});

it('keeps a text-only step usable without artwork or a heading', () => {
  const html = renderToStaticMarkup(<CreatorJourneyShowcase config={{
    name: 'features-grid', presentation: 'journey', badge: 'Steps',
    features: [{title: 'Share', description: 'Send the link.'}],
  }} />);
  expect(html).toContain('Send the link.');
  expect(html).not.toContain('creator-journey-artwork');
});

it('omits empty tab controls when no steps are configured', () => {
  const html = renderToStaticMarkup(<CreatorJourneyShowcase config={{
    name: 'features-grid', presentation: 'journey', description: 'Getting started',
  }} />);
  expect(html).toContain('Getting started');
  expect(html).not.toContain('role="tablist"');
});
