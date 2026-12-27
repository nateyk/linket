import {LandingPageContext} from '@common/ui/landing-page/landing-page-context';
import {HeroSplitWithScreenshot} from '@common/ui/landing-page/hero/hero-split-with-screenshot';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

const motionPreference = vi.hoisted(() => ({reduced: false}));

vi.mock('framer-motion', async importOriginal => {
  const original = await importOriginal<typeof import('framer-motion')>();
  return {...original, useReducedMotion: () => motionPreference.reduced};
});

vi.mock('@ui/themes/use-is-dark-mode', () => ({
  useIsDarkMode: () => false,
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => message,
}));
vi.mock('@common/ui/navigation/navbar/logo', () => ({
  Logo: () => null,
}));

function renderHero(presentation?: 'creator', collage = false, includeSecondImage = true, deviceMockup?: boolean) {
  return renderToStaticMarkup(
    <LandingPageContext.Provider value={{defaultIcons: {}, sections: []}}>
      <HeroSplitWithScreenshot
        config={{
          name: 'hero-split-with-screenshot',
          presentation,
          deviceMockup,
          imageAlt: deviceMockup ? 'Mela Studio demo storefront on laptop and phone' : undefined,
          badge: 'Creator storefront',
          title: 'Create your storefront. Sell what you make.',
          image: {
            src: deviceMockup ? '/uploads/mela-studio-device-mockup.png' : 'images/landing/creator-hero.svg',
            width: deviceMockup ? 1600 : 1280,
            height: deviceMockup ? 936 : 880,
          },
          supportingImages: collage
            ? [
                {src: 'images/landing/creator-storefront.svg'},
                ...(includeSecondImage
                  ? [{src: 'images/landing/creator-checkout.svg'}]
                  : []),
              ]
            : undefined,
        }}
      />
    </LandingPageContext.Provider>,
  );
}

describe('Linket homepage hero background', () => {
  it('renders the editorial creator hero only when enabled', () => {
    const html = renderToStaticMarkup(
      <LandingPageContext.Provider value={{defaultIcons: {}, sections: []}}>
        <HeroSplitWithScreenshot config={{
          name: 'hero-split-with-screenshot', presentation: 'creator',
          showStorefrontPreview: true, showcaseLayout: true, title: 'Your storefront, built to sell',
        }} />
      </LandingPageContext.Provider>,
    );
    expect(html).toContain('creator-showcase-hero');
    expect(html).toContain('creator-showcase-statement');
    expect(html).toContain('Mela Studio on Linket');
  });

  it('renders an uploaded screenshot in the editorial frame for the showcase hero', () => {
    const html = renderToStaticMarkup(
      <LandingPageContext.Provider value={{defaultIcons: {}, sections: []}}>
        <HeroSplitWithScreenshot config={{
          name: 'hero-split-with-screenshot', presentation: 'creator',
          showStorefrontPreview: true, showcaseLayout: true,
          showcaseImage: {src: '/uploads/storefront.png', width: 1920, height: 1298},
          imageAlt: 'Mela Studio storefront',
        }} />
      </LandingPageContext.Provider>,
    );
    expect(html).toContain('/uploads/storefront.png');
    expect(html).toContain('alt="Mela Studio storefront"');
    expect(html).toContain('width="1920"');
    expect(html).toContain('height="1298"');
    expect(html).toContain('creator-hero-mat');
    expect(html).toContain('Storefront preview');
    expect(html).not.toContain('link.et/selamstudio');
    expect(html).not.toContain('Mela Studio on Linket');
  });

  it('renders a labelled storefront showcase for the centered creator hero', () => {
    const html = renderToStaticMarkup(
      <LandingPageContext.Provider value={{defaultIcons: {}, sections: []}}>
        <HeroSplitWithScreenshot config={{
          name: 'hero-split-with-screenshot',
          presentation: 'creator',
          showStorefrontPreview: true,
          title: 'Build a storefront for your digital business',
          image: {src: '/uploads/custom.png'},
        }} />
      </LandingPageContext.Provider>,
    );

    expect(html).toContain('Mela Studio on Linket');
    expect(html).toContain('Mela Studio');
    expect(html).toContain('Build a storefront for your digital business');
    expect(html).not.toContain('/uploads/custom.png');
  });

  it('renders a saved single-image creator hero without its legacy frame, even without a mockup flag', () => {
    const html = renderHero('creator');

    expect(html).toContain('Create your storefront. Sell what you make.');
    expect(html).toContain('images/landing/creator-hero.svg');
    expect(html).not.toContain('mask-[radial-gradient(');
    expect(html).toContain('blur-3xl');
    expect(html).toContain('data-slot="creator-hero-artwork"');
    expect(html).toContain('background-size:40px 40px');
    expect(html).toContain('mask-image:radial-gradient(ellipse at center');
    expect(html).toContain('data-slot="creator-device-mockup"');
    expect(html).not.toContain('rounded-2xl border border-primary/10');
    expect(html).not.toContain('bg-background/75');
    expect(html).toContain('object-contain');
    expect(html).not.toContain('linket-creator-dots');
    expect(html).not.toContain('<circle');
  });

  it('renders the three-image creator collage only when both supporting images exist', () => {
    const html = renderHero('creator', true);

    expect(html).toContain('images/landing/creator-hero.svg');
    expect(html).toContain('images/landing/creator-storefront.svg');
    expect(html).toContain('images/landing/creator-checkout.svg');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('<circle');
  });

  it('shows the original single-image hero when only one supporting image exists', () => {
    const html = renderHero('creator', true, false);

    expect(html).toContain('images/landing/creator-hero.svg');
    expect(html).not.toContain('images/landing/creator-storefront.svg');
    expect(html).not.toContain('images/landing/creator-checkout.svg');
    expect(html).toContain('data-slot="creator-device-mockup"');
    expect(html).not.toContain('rounded-2xl border border-primary/10');
  });

  it('renders the collage without floating animation for reduced-motion users', () => {
    motionPreference.reduced = true;
    try {
      const html = renderHero('creator', true);
      expect(html).toContain('images/landing/creator-storefront.svg');
      expect(html).toContain('images/landing/creator-checkout.svg');
    } finally {
      motionPreference.reduced = false;
    }
  });

  it('displays the original transparent mockup directly, overriding saved collage images', () => {
    const html = renderHero('creator', true, true, true);

    expect(html).toContain('data-slot="creator-device-mockup"');
    expect(html).toContain('/uploads/mela-studio-device-mockup.png');
    expect(html).toContain('Mela Studio demo storefront on laptop and phone');
    expect(html).toContain('width="1600"');
    expect(html).toContain('height="936"');
    expect(html).toMatch(/fetch[Pp]riority="high"/);
    expect(html).toContain('object-contain');
    expect(html).not.toContain('images/landing/creator-storefront.svg');
    expect(html).not.toContain('images/landing/creator-checkout.svg');
    expect(html).not.toContain('rounded-2xl border border-primary/10');
    expect(html).toContain('lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)]');
    expect(html).toContain('font-bold!');
    expect(html).toContain('gap-8');
    expect(html).toContain('lg:gap-12');
    expect(html).toContain('lg:py-24');
    expect(html).toContain('lg:max-w-none');
  });

  it('renders a frameless single image even when the saved mockup flag is false', () => {
    const html = renderHero('creator', false, true, false);
    expect(html).toContain('data-slot="creator-device-mockup"');
    expect(html).not.toContain('bg-background/75');
  });

  it('does not change a standard non-creator hero when the mockup flag is present', () => {
    const html = renderHero(undefined, false, true, true);

    expect(html).not.toContain('data-slot="creator-device-mockup"');
    expect(html).not.toContain('data-slot="creator-hero-artwork"');
    expect(html).toContain('mask-[radial-gradient(');
  });

  it('retains the grid and glow for standard non-creator heroes', () => {
    const html = renderHero();

    expect(html).toContain('mask-[radial-gradient(');
    expect(html).toContain('blur-3xl');
    expect(html).not.toContain('linket-creator-dots');
  });
});
