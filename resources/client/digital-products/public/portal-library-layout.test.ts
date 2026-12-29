import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';

const layout = fs.readFileSync(
  path.resolve(
    'resources/client/digital-products/public/portal-library-layout.tsx',
  ),
  'utf8',
);
const section = fs.readFileSync(
  path.resolve(
    'resources/client/digital-products/public/portal-section-layout.tsx',
  ),
  'utf8',
);
const sidebar = fs.readFileSync(
  path.resolve(
    'resources/client/digital-products/public/my-portal-sidebar.tsx',
  ),
  'utf8',
);
const library = fs.readFileSync(
  path.resolve(
    'resources/client/digital-products/public/my-portal-library.tsx',
  ),
  'utf8',
);
const orderLookup = fs.readFileSync(
  path.resolve(
    'resources/client/digital-products/public/order-lookup-page.tsx',
  ),
  'utf8',
);

const bottomNav = fs.readFileSync(
  path.resolve(
    'resources/client/digital-products/public/portal-bottom-navbar.tsx',
  ),
  'utf8',
);
const navItems = fs.readFileSync(
  path.resolve('resources/client/digital-products/public/portal-nav-items.ts'),
  'utf8',
);

describe('portal library dashboard shell isolation', () => {
  test('uses a dedicated DashboardLayout name, not account-settings modules', () => {
    expect(layout).toContain('linket-my-portal');
    expect(layout).toContain('DashboardLayout.Root');
    expect(layout).not.toContain('@app/account-settings');
    expect(section).toContain('DashboardLayout.MainSection');
    expect(section).not.toContain('@app/account-settings');
    expect(sidebar).not.toContain('@app/account-settings');
    expect(library).not.toContain('@app/account-settings');
    expect(orderLookup).not.toContain('@app/account-settings');
    expect(library).toContain('PortalLibraryLayout');
    expect(orderLookup).toContain('MyPortalLibrary');
  });
});

describe('portal home is labelled My Portal', () => {
  test('library home section and sidebar label the /myportal destination My Portal', () => {
    // The URL stays /myportal; only the navigation label changes, so the
    // section key remains 'overview' internally.
    expect(library).toContain(`activeSection === 'overview' ? (`);
    expect(library).toContain('<Trans message="My Portal" />');
    expect(library).not.toContain('<Trans message="Overview" />');
    // The label lives in the shared nav-items module; the sidebar renders
    // it from portalLibraryItems.
    expect(sidebar).toContain('portalLibraryItems()');
    expect(navItems).toContain(`section: 'overview',`);
    expect(navItems).toContain(`label: 'My Portal',`);
    expect(navItems).not.toContain(`label: 'Overview',`);
  });

  test('portal sections title the browser tab with the section title', () => {
    expect(section).toContain('StaticPageTitle');
    expect(section).toContain('<StaticPageTitle>{title}</StaticPageTitle>');
  });
});

describe('portal sidebar and bottom nav share one item source', () => {
  test('both render the same library destinations from portal-nav-items', () => {
    expect(sidebar).toContain("from './portal-nav-items'");
    expect(sidebar).toContain('portalLibraryItems()');
    expect(bottomNav).toContain("from './portal-nav-items'");
    expect(bottomNav).toContain('portalLibraryItems()');
    // The shared module, not either component, owns the labels.
    expect(navItems).toContain(`label: 'My Portal',`);
    expect(navItems).toContain(`label: 'My courses',`);
    expect(navItems).toContain(`label: 'Audio library',`);
    expect(navItems).toContain(`shortLabel: 'Audio',`);
    expect(sidebar).not.toContain(`label: 'My courses',`);
    expect(sidebar).not.toContain(`label: 'Audio library',`);
  });

  test('Tickets is available in Account on desktop and mobile', () => {
    expect(sidebar).toContain('<Link to="/myportal/tickets" />');
    expect(navItems).not.toContain(`label: 'Tickets',`);
    expect(bottomNav).toContain("navigate('/myportal/tickets')");
    expect(navItems.indexOf("section: 'downloads'")).toBeLessThan(
      navItems.indexOf("section: 'audio'"),
    );
    expect(sidebar).not.toContain('Sidebar.MenuBadge');
  });

  test('portal logo goes home and the account menu links back to the seller', () => {
    expect(sidebar).toContain('url="/myportal"');
    expect(sidebar).toContain('<Trans message="Back to seller dashboard" />');
    expect(sidebar).toContain('<Link to="/dashboard" />');
    expect(bottomNav).toContain(`navigate('/dashboard')`);
    expect(bottomNav).toContain('<Trans message="Back to seller dashboard" />');
  });

  test('library layout mounts the bottom nav on compact widths', () => {
    expect(layout).toContain('PortalBottomNavbar');
    expect(layout).toContain('nav?: PortalBottomNavProps');
    expect(bottomNav).toContain('max-width: 1024px');
  });

  test('an unknown ?section= redirects to /myportal instead of rendering Overview', () => {
    expect(library).toContain('parsePortalSection(searchParams.get(');
    expect(library).toContain('activeSection === null');
    expect(library).toContain('<Navigate to={account ? accountPurchasesPath : "/myportal"} replace />');
    expect(library).not.toContain(
      `parsePortalSection(searchParams.get('section')) ?? 'overview'`,
    );
  });
});
