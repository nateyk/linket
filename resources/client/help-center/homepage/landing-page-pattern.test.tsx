import {renderToStaticMarkup} from 'react-dom/server';
import {expect, test} from 'vitest';
import {LandingPagePattern} from './landing-page-pattern';

test('keeps the decorative help-center grid without a primary color overlay', () => {
  const html = renderToStaticMarkup(<LandingPagePattern />);
  expect(html).toContain('data-slot="help-center-pattern"');
  expect(html).toContain('<pattern');
  expect(html).toContain('stroke-foreground/10');
  expect(html).not.toContain('from-primary');
  expect(html).not.toContain('mix-blend-overlay');
  expect(html).toContain('aria-hidden="true"');
});
