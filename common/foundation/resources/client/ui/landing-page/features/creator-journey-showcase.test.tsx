import {CreatorJourneyShowcase} from '@common/ui/landing-page/features/creator-journey-showcase';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, it, vi} from 'vitest';

vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));

it('renders labelled tabs and the first offer panel', () => {
  const html = renderToStaticMarkup(<CreatorJourneyShowcase config={{
    name: 'features-grid', presentation: 'journey', title: 'How it works',
    features: [
      {title: 'Publish', description: 'Add an offer.', image: {src: '/uploads/storefront.png', width: 1920, height: 1298}},
      {title: 'Share', description: 'Share your link.'},
    ],
  }} />);
  expect(html).toContain('role="tablist"');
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
