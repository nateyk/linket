import {FeatureWithScreenshot} from '@common/ui/landing-page/features/feature-with-screenshot';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => message,
}));
vi.mock('@common/ui/landing-page/config-icon', () => ({
  ConfigIcon: () => <span data-slot="test-icon" />,
  ConfigIconWithBg: () => <span data-slot="test-icon" />,
}));

const base = {
  name: 'feature-with-screenshot' as const,
  title: 'A storefront that looks like you',
  badge: 'Linket creator',
  description: 'Share your work with your audience.',
  presentation: 'creator' as const,
  features: [{title: 'Customize', description: 'Choose your page layout.'}],
  image: {src: '/images/desktop-store.png', width: 1200, height: 800},
};

describe('creator homepage product screenshot showcase', () => {
  it('uses the dark storefront showcase for the editorial layout', () => {
    const html = renderToStaticMarkup(<FeatureWithScreenshot showcase config={{
      ...base, mediaVariant: 'browser', image: {src: 'images/landing/creator-storefront.svg'},
    }} />);
    expect(html).toContain('creator-showcase-storefront');
    expect(html).toContain('Mela Studio on Linket');
    expect(html).toContain('Choose your page layout.');
  });

  it('centers the storefront artwork and feature details when enabled', () => {
    const html = renderToStaticMarkup(
      <FeatureWithScreenshot config={{...base, mediaVariant: 'browser', centeredLayout: true}} />,
    );
    expect(html).toContain('max-w-4xl');
    expect(html).toContain('A storefront that looks like you');
    expect(html).toContain('Choose your page layout.');
    expect(html).toContain('/images/desktop-store.png');
  });

  it('renders desktop and mobile artwork without an extra browser or phone frame', () => {
    const html = renderToStaticMarkup(
      <FeatureWithScreenshot config={{
        ...base,
        mediaVariant: 'browser',
        imageAlt: 'Storefront builder desktop screenshot',
        mobileImage: {src: '/images/mobile-store.png', width: 400, height: 840},
        mobileImageAlt: 'Storefront mobile screenshot',
      }} />,
    );
    expect(html).toContain('data-slot="creator-storefront-artwork"');
    expect(html).not.toContain('data-slot="creator-screenshot-frame"');
    expect(html).not.toContain('border-[3px]');
    expect(html).not.toContain('bg-background');
    expect(html).toContain('/images/desktop-store.png');
    expect(html).toContain('/images/mobile-store.png');
    expect(html).toContain('Storefront builder desktop screenshot');
    expect(html).toContain('Storefront mobile screenshot');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('<h2');
    expect(html).toContain('A storefront that looks like you');
  });

  it('shows a single checkout screenshot with no phone overlay when not uploaded', () => {
    const html = renderToStaticMarkup(
      <FeatureWithScreenshot config={{
        ...base,
        mediaVariant: 'checkout',
        imageAlt: 'Illustrative Chapa checkout',
      }} />,
    );
    expect(html).toContain('data-slot="creator-screenshot-frame"');
    expect(html).toContain('Illustrative Chapa checkout');
    expect(html).toContain('block h-auto w-full object-contain');
    expect(html).not.toContain('rounded-card border border-border bg-card p-2');
    expect(html).toContain('bg-background text-foreground');
    expect(html).toContain('py-16 sm:py-20 lg:py-24');
    expect(html).not.toContain('mobile-store.png');
  });

  it('renders existing single-image configurations without an outer frame', () => {
    const html = renderToStaticMarkup(
      <FeatureWithScreenshot config={{...base, mediaVariant: 'standard'}} />,
    );
    expect(html).not.toContain('data-slot="creator-screenshot-frame"');
    expect(html).toContain('data-slot="creator-storefront-artwork"');
    expect(html).toContain('/images/desktop-store.png');
    expect(html).not.toContain('shadow-lg');
  });

  it('shows only the main phone and two configured card images without enclosing frames', () => {
    const html = renderToStaticMarkup(
      <FeatureWithScreenshot config={{
        ...base,
        mediaVariant: 'showcase',
        imagePanel: true,
        image: {src: '/images/phone.png', width: 786, height: 1618},
        productImage: {src: '/images/product-card.png'},
        salesImage: {src: '/images/sales-card.png'},
        mobileImage: {src: '/images/unused-mobile.png'},
      }} />,
    );

    expect(html).toContain('data-slot="creator-storefront-artwork"');
    expect(html).toContain('data-artwork-layout="cards"');
    expect(html).toContain('/images/phone.png');
    expect(html).toContain('/images/product-card.png');
    expect(html).toContain('/images/sales-card.png');
    expect(html).not.toContain('/images/unused-mobile.png');
    expect(html).not.toContain('data-slot="creator-screenshot-frame"');
    expect(html).not.toContain('shadow-lg');
    expect(html).toContain('Example storefront and illustrative sales data');
    expect(html).toContain('lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)]');
  });

  it('uses the whole artwork area for a standalone mockup and hides empty card slots', () => {
    const html = renderToStaticMarkup(
      <FeatureWithScreenshot config={{...base, mediaVariant: 'showcase'}} />,
    );

    expect(html).toContain('/images/desktop-store.png');
    expect(html).toContain('data-artwork-layout="single"');
    expect(html).not.toContain('w-[46%]');
    expect(html).not.toContain('Illustrative sales dashboard');
    expect(html).not.toContain('Example storefront and illustrative sales data');
  });

  it('preserves the existing non-creator feature image layout', () => {
    const html = renderToStaticMarkup(
      <FeatureWithScreenshot config={{...base, presentation: undefined}} />,
    );

    expect(html).not.toContain('data-slot="creator-storefront-artwork"');
    expect(html).toContain('rounded-xl border shadow-xl');
  });
});
