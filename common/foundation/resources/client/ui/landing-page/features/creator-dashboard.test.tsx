import FeaturesGrid from '@common/ui/landing-page/features/features-grid';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, it, vi} from 'vitest';

vi.mock('@common/ui/landing-page/config-icon', () => ({ConfigIcon: () => null}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));

it('limits sample sales to the showcase business tools grid', () => {
  const config = {
    name: 'features-grid' as const,
    features: [{title: 'Orders', description: 'Track sales', icon: 'insights'}],
  };
  const html = renderToStaticMarkup(<FeaturesGrid config={config} showcase />);
  expect(html).toContain('Sample data');
  expect(html).toContain('Arden Brand Kit');
  expect(html).toContain('Track sales');
  expect(html.match(/<rect /g)).toHaveLength(7);
  expect(renderToStaticMarkup(<FeaturesGrid config={config} />)).not.toContain('Sample data');
  expect(renderToStaticMarkup(<FeaturesGrid config={{...config, features: []}} showcase />)).not.toContain('Sample data');
});
