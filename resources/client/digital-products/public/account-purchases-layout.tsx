import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Sidebar} from '@common/ui/dashboard/sidebar';
import {Navbar} from '@common/ui/navigation/navbar/navbar';
import {Trans} from '@ui/i18n/trans';
import {ChevronLeftIcon} from 'lucide-react';
import type {ReactNode} from 'react';
import {Link, useLocation} from 'react-router';
import {portalLibraryItems} from './portal-nav-items';
import {accountPurchasesPath} from './account-purchases-paths';

export function AccountPurchasesLayout({children}: {children: ReactNode}) {
  const {pathname, search} = useLocation();
  const section = pathname.startsWith(accountPurchasesPath + '/courses') ? 'courses'
    : pathname.startsWith(accountPurchasesPath + '/downloads') ? 'downloads'
    : pathname.startsWith(accountPurchasesPath + '/audio') ? 'audio'
    : new URLSearchParams(search).get('section') ?? 'overview';
  const order = ['overview', 'orders', 'courses', 'downloads', 'audio'];
  const items = portalLibraryItems().filter(item => order.includes(item.section))
    .sort((a, b) => order.indexOf(a.section) - order.indexOf(b.section));

  return (
    <DashboardLayout.Root name="linket-account-purchases">
      <DashboardLayout.Navbar className="h-11.5">
        <Navbar.Logo layout="dashboard" />
        <Navbar.Content className="ml-auto">
          <Navbar.AuthContent />
        </Navbar.Content>
      </DashboardLayout.Navbar>
      <DashboardLayout.Content>
        <Sidebar.Root collapsible="icon" width="w-54">
          <Sidebar.Header>
            <Sidebar.MenuButton render={<Link to="/dashboard" />} icon={<ChevronLeftIcon />} className="text-base font-semibold">
              <Trans message="Purchases" />
            </Sidebar.MenuButton>
          </Sidebar.Header>
          <Sidebar.Content>
            <Sidebar.Group>
              <Sidebar.GroupContent>
                <Sidebar.Menu>
                  {items.map(item => {
                    const Icon = item.icon;
                    const target = item.section === 'overview'
                      ? accountPurchasesPath
                      : accountPurchasesPath + '?section=' + item.section;
                    return (
                      <Sidebar.MenuItem key={item.section}>
                        <Sidebar.MenuButton render={<Link to={target} />} icon={<Icon aria-hidden />} aria-current={section === item.section ? 'page' : undefined}>
                          {<Trans message={item.section === 'overview' ? 'Overview' : item.section === 'courses' ? 'Courses' : item.section === 'audio' ? 'Audio' : item.label} />}
                        </Sidebar.MenuButton>
                      </Sidebar.MenuItem>
                    );
                  })}
                </Sidebar.Menu>
              </Sidebar.GroupContent>
            </Sidebar.Group>
          </Sidebar.Content>
        </Sidebar.Root>
        {children}
      </DashboardLayout.Content>
    </DashboardLayout.Root>
  );
}
