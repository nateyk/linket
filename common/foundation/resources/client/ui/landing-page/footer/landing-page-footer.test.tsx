import {renderToStaticMarkup} from 'react-dom/server';
import {expect, test, vi} from 'vitest';
import {LandingPageFooter} from './landing-page-footer';

const state = vi.hoisted(() => ({
  guides: [] as {href: string; label: string}[],
}));

vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({
  getBootstrapData: () => ({loaders: {landingPage: {guideLinks: state.guides}}}),
}));

vi.mock('@common/ui/footer/footer', () => ({
  Footer: ({padding}: {padding?: string}) => <footer className={padding} />,
}));

test('groups existing guides above the compact shared footer', () => {
  state.guides = [{href: '/features/downloads', label: 'Digital downloads'}];
  const html = renderToStaticMarkup(<LandingPageFooter config={{name: 'footer'}} />);
  expect(html).toContain('aria-label="Creator guides"');
  expect(html).toContain('href="/features/about-linket"');
  expect(html).toContain('href="/features/downloads"');
  expect(html).toContain('min-h-11');
  expect(html).toContain('border-t border-border');
  expect(html).toContain('<footer');
});

test('does not render an empty guide navigation', () => {
  state.guides = [];
  const html = renderToStaticMarkup(<LandingPageFooter config={{name: 'footer'}} />);
  expect(html).not.toContain('Creator guides');
  expect(html).toContain('<footer');
});
