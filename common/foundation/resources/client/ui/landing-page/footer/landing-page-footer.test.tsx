import {renderToStaticMarkup} from 'react-dom/server';
import {expect, test, vi} from 'vitest';
import {LandingPageFooter} from './landing-page-footer';

vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({
  getBootstrapData: () => ({loaders: {landingPage: {
    guideLinks: [{href: '/features/downloads', label: 'Digital downloads'}],
  }}}),
}));

vi.mock('@common/ui/footer/footer', () => ({
  Footer: ({padding}: {padding?: string}) => (
    <footer className={padding}><a href="/privacy-policy">Privacy Policy</a></footer>
  ),
}));

test('renders only the shared footer even when legacy guide data exists', () => {
  const html = renderToStaticMarkup(<LandingPageFooter config={{name: 'footer'}} />);
  expect(html).not.toContain('Creator guides');
  expect(html).not.toContain('/features/downloads');
  expect(html).not.toContain('/features/about-linket');
  expect(html).toContain('<footer');
  expect(html).toContain('Privacy Policy');
});
