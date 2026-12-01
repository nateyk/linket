import {cn} from '@ui/utils/cn';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import {useIsDarkMode} from '@ui/themes/use-is-dark-mode';
import {brandingLogoUrl} from '@common/ui/navigation/navbar/branding-logo-url';
import {LifeBuoyIcon} from 'lucide-react';
import {ReactNode} from 'react';
import {Link, useLocation} from 'react-router';

type PortalNavItem = {
  to: string;
  label: string;
  isActive: boolean;
};

export function MyPortalShell({
  children,
  wide = false,
}: {
  children: ReactNode;
  wide?: boolean;
}) {
  const {branding} = useSettings();
  const isDarkMode = useIsDarkMode();
  const logo = isDarkMode
    ? branding.logo_light || branding.logo_dark
    : branding.logo_dark || branding.logo_light;
  const {pathname, search} = useLocation();
  const section = new URLSearchParams(search).get('section');
  const navItems: PortalNavItem[] = [
    {
      to: '/my-portal?section=courses',
      label: 'My courses',
      isActive:
        section === 'courses' ||
        pathname.startsWith('/my-portal/courses'),
    },
    {
      to: '/my-portal?section=downloads',
      label: 'Downloads',
      isActive:
        section === 'downloads' ||
        pathname.startsWith('/my-portal/downloads'),
    },
    {
      to: '/my-portal?section=orders',
      label: 'Orders',
      isActive:
        section === 'orders' ||
        pathname.startsWith('/my-portal/purchases'),
    },
  ];
  const isSupportActive = pathname.startsWith('/my-portal/tickets');
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          {logo ? (
            <Link
              to="/my-portal"
              aria-label={branding.site_name}
              className="flex shrink-0 items-center gap-2"
            >
              <img src={brandingLogoUrl(logo)} alt="" className="h-7 w-auto" />
              <span className="text-sm font-medium text-foreground">
                <Trans message="My Portal" />
              </span>
            </Link>
          ) : (
            <Link
              to="/my-portal"
              aria-label={branding.site_name}
              className="flex shrink-0 items-center gap-2 text-base font-semibold text-foreground"
            >
              {branding.site_name}
              <span className="text-sm font-medium">
                <Trans message="My Portal" />
              </span>
            </Link>
          )}
          <Link
            to="/my-portal/tickets"
            aria-current={isSupportActive ? 'page' : undefined}
            className={cn(
              'ms-auto inline-flex shrink-0 items-center gap-1.5 text-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:order-3 sm:ms-0',
              isSupportActive
                ? 'font-medium text-foreground'
                : 'text-muted-foreground',
            )}
          >
            <LifeBuoyIcon className="size-4" aria-hidden="true" />
            <Trans message="Support" />
          </Link>
          <nav
            aria-label="My Portal"
            className="order-3 flex w-full items-center gap-1 overflow-x-auto sm:order-2 sm:w-auto sm:flex-1"
          >
            {navItems.map(item => (
              <Link
                key={item.to}
                to={item.to}
                aria-current={item.isActive ? 'page' : undefined}
                className={cn(
                  'inline-flex shrink-0 items-center rounded-full px-3 py-1.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  item.isActive
                    ? 'bg-secondary font-medium text-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                <Trans message={item.label} />
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <div
        className={cn(
          'mx-auto w-full flex-1 px-4 pb-8 sm:px-6 lg:px-8',
          wide ? 'max-w-7xl' : 'max-w-2xl',
        )}
      >
        {children}
      </div>

      <footer className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
        <span>
          © {new Date().getFullYear()}, {branding.site_name}.
        </span>
        <span className="hidden sm:inline">
          <Trans message="Purchases stay tied to your verified email." />
        </span>
      </footer>
    </div>
  );
}
