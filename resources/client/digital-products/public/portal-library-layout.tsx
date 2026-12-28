import {AccountPurchasesLayout} from './account-purchases-layout';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import type {ReactNode} from 'react';
import {
  PortalBottomNavbar,
  type PortalBottomNavProps,
} from './portal-bottom-navbar';

/** Dedicated buyer-library dashboard shell — isolated from the account settings app. */
export function PortalLibraryLayout({
  children,
  nav,
  account = false,
}: {
  children: ReactNode;
  /** Bottom-nav state; when provided the portal bottom nav renders on compact widths. */
  nav?: PortalBottomNavProps;
  account?: boolean;
}) {
  if (account) return <AccountPurchasesLayout>{children}</AccountPurchasesLayout>;
  return (
    <DashboardLayout.Root name="linket-my-portal">
      <DashboardLayout.Content>{children}</DashboardLayout.Content>
      {nav ? <PortalBottomNavbar {...nav} /> : null}
    </DashboardLayout.Root>
  );
}
