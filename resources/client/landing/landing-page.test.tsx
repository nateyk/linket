import {Component} from './landing-page';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect, it, vi} from 'vitest';

vi.mock('@app/dashboard/layout/sidenav/dashboard-sidebar-icons', () => ({sharedDashboardIcons: {}}));
vi.mock('@app/landing/landing-page-stats', () => ({LandingPageStats: () => null}));
vi.mock('@app/landing/use-landing-page-data', () => ({
  useLandingPageData: () => ({data: {sections: []}}),
}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));
vi.mock('@shadcn/button/button', () => ({
  buttonVariants: () => '',
  LinkButton: ({to, children}: {to: string; children: React.ReactNode}) => <a href={to}>{children}</a>,
}));
vi.mock('@common/ui/landing-page/landing-page', async () => {
  const {useContext} = await import('react');
  const {LandingPageContext} = await import('@common/ui/landing-page/landing-page-context');
  return {
    LandingPage: () => {
      const {defaultIcons, afterSections} = useContext(LandingPageContext);
      return <main>
        <div>{Object.keys(defaultIcons).map(name => <span key={name} data-icon={name} />)}</div>
        {afterSections}
      </main>;
    },
  };
});

it('provides creator icons and links to public discovery pages', () => {
  const html = renderToStaticMarkup(<Component />);
  for (const icon of ['ebook', 'download', 'course', 'service', 'palette', 'storefront', 'mobile', 'payment', 'delivery', 'wallet', 'share-link', 'notification']) {
    expect(html).toContain('data-icon="' + icon + '"');
  }
  for (const path of ['/features/downloads', '/features/courses', '/features/link-in-bio', '/pricing']) {
    expect(html).toContain('href="' + path + '"');
  }
  expect(html).toContain('What would you like to sell?');
});
