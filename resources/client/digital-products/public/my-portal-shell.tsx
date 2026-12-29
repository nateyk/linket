import {AccountPurchasesLayout} from './account-purchases-layout';
import {PortalSectionLayout} from './portal-section-layout';
import {isAccountPurchasesPath, purchasePageHref} from './account-purchases-paths';
import {cn} from '@ui/utils/cn';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import {useIsDarkMode} from '@ui/themes/use-is-dark-mode';
import {Logo} from '@common/ui/navigation/navbar/logo';
import {auth} from '@common/auth/use-auth';
import {LifeBuoyIcon} from 'lucide-react';
import {ReactNode} from 'react';
import {Link, useLocation, useNavigate} from 'react-router';
import {PortalBottomNavbar} from './portal-bottom-navbar';
import type {PortalSection} from './portal-section';

function sectionForShellPath(pathname: string): PortalSection {
  if (pathname.startsWith('/myportal/courses')) return 'courses';
  if (pathname.startsWith('/myportal/downloads')) return 'downloads';
  if (pathname.startsWith('/myportal/audio')) return 'audio';
  if (pathname.startsWith('/myportal/orders')) return 'orders';
  return 'overview';
}

export function MyPortalShell({
  children,
  wide = false,
}: {
  children: ReactNode;
  wide?: boolean;
}) {
  const {branding} = useSettings();
  const isDarkMode = useIsDarkMode();
  const {pathname} = useLocation();
  const navigate = useNavigate();
  if (isAccountPurchasesPath(pathname)) {
    return <AccountPurchasesLayout>
      <PortalSectionLayout title={<Trans message="Purchases" />}>{children}</PortalSectionLayout>
    </AccountPurchasesLayout>;
  }
  const logo = isDarkMode
    ? branding.logo_light || branding.logo_dark
    : branding.logo_dark || branding.logo_light;
  return (
    <div className="flex min-h-screen flex-col bg-background max-[1025px]:h-dvh max-[1025px]:min-h-0">
      <header className="sticky top-0 z-10 shrink-0 border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-7xl items-center px-4 py-3 sm:px-6 lg:px-8">
          {logo ? (
            <Logo logoType="wide" className="h-7" url={purchasePageHref("/myportal")} />
          ) : (
            <Link
              to={purchasePageHref("/myportal")}
              aria-label={branding.site_name}
              className="text-base font-semibold text-foreground"
            >
              {branding.site_name}
            </Link>
          )}
        </div>
      </header>

      {/* Keep compact scrolling between the header and navigation so Tab cannot land behind either. */}
      <div className="contents max-[1025px]:flex max-[1025px]:min-h-0 max-[1025px]:flex-1 max-[1025px]:scroll-py-3 max-[1025px]:flex-col max-[1025px]:overflow-y-auto">
        <div
          className={cn(
            'mx-auto w-full flex-1 px-4 pb-8 sm:px-6 lg:px-8',
            wide ? 'max-w-7xl' : 'max-w-2xl',
          )}
        >
          {children}
        </div>

        <footer className="mx-auto flex w-full max-w-7xl shrink-0 items-center justify-between gap-4 px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <span>
            © {new Date().getFullYear()}, {branding.site_name}.
          </span>
          <span className="hidden sm:inline">
            <Trans message="Purchases stay tied to your verified email." />
          </span>
          <Link
            to="/myportal/tickets"
            className="inline-flex shrink-0 items-center gap-1.5 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LifeBuoyIcon className="size-4" aria-hidden="true" />
            <Trans message="Support" />
          </Link>
        </footer>
      </div>

      <PortalBottomNavbar
        mode={auth.isLoggedIn ? 'auth' : 'guest'}
        email={auth.user?.email || undefined}
        activeSection={sectionForShellPath(pathname)}
        onSectionChange={section => {
          if (section === 'overview') {
            navigate(purchasePageHref('/myportal'));
            return;
          }
          navigate(purchasePageHref(`/myportal?section=${section}`));
        }}
      />
    </div>
  );
}
