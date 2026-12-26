/** @vitest-environment jsdom */
import {cleanup, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, expect, test, vi} from 'vitest';
import {CreatorJourneyShowcase} from './creator-journey-showcase';

vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));
afterEach(cleanup);

test('switches the visible journey panel with mouse and keyboard', async () => {
  const user = userEvent.setup();
  render(<CreatorJourneyShowcase config={{
    name: 'features-grid', presentation: 'journey', title: 'How it works',
    features: [
      {title: 'Publish', description: 'Add an offer.'},
      {title: 'Share', description: 'Share your link.'},
    ],
  }} />);
  const publish = screen.getByRole('tab', {name: 'Publish'});
  const share = screen.getByRole('tab', {name: 'Share'});
  expect(publish.getAttribute('aria-selected')).toBe('true');
  await user.click(share);
  expect(screen.getByRole('tabpanel').textContent).toContain('Share your link.');
  await user.keyboard('{ArrowLeft}');
  expect(publish.getAttribute('aria-selected')).toBe('true');
  expect(screen.getByRole('tabpanel').textContent).toContain('Add an offer.');
});

test('renders each illustration and supports custom or missing images', async () => {
  const user = userEvent.setup();
  render(<CreatorJourneyShowcase config={{
    name: 'features-grid', presentation: 'journey', title: 'How it works',
    features: [
      {title: 'Storefront', description: 'Your page', image: {src: 'images/landing/creator-storefront.svg'}},
      {title: 'Share', description: 'Your link', image: {src: 'images/landing/creator-hero.svg'}},
      {title: 'Checkout', description: 'Your order', image: {src: 'images/landing/creator-checkout.svg'}},
      {title: 'Custom', description: 'Your image', image: {src: '/uploads/custom.svg'}},
      {title: 'Plain', description: 'No image'},
    ],
  }} />);
  expect(screen.getByRole('tabpanel').querySelector('img')?.getAttribute('src')).toContain('creator-storefront.svg');
  await user.click(screen.getByRole('tab', {name: 'Share'}));
  expect(screen.getByRole('tabpanel').querySelector('img')?.getAttribute('src')).toContain('creator-hero.svg');
  await user.click(screen.getByRole('tab', {name: 'Checkout'}));
  expect(screen.getByRole('tabpanel').querySelector('img')?.getAttribute('src')).toContain('creator-checkout.svg');
  await user.click(screen.getByRole('tab', {name: 'Custom'}));
  expect(screen.getByRole('tabpanel').querySelector('img')?.getAttribute('src')).toContain('/uploads/custom.svg');
  await user.click(screen.getByRole('tab', {name: 'Plain'}));
  expect(screen.getByRole('tabpanel').querySelector('img')).toBeNull();
  expect(screen.getByRole('tabpanel').textContent).toContain('No image');
});
