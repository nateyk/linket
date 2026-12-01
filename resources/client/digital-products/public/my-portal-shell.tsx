import {cn} from '@ui/utils/cn';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import {useIsDarkMode} from '@ui/themes/use-is-dark-mode';
import {brandingLogoUrl} from '@common/ui/navigation/navbar/branding-logo-url';
import {LifeBuoyIcon} from 'lucide-react';
import {ReactNode} from 'react';
import {Link} from 'react-router';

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
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-7xl items-center px-4 py-3 sm:px-6 lg:px-8">
          {logo ? (
            <Link
              to="/my-portal"
              aria-label={branding.site_name}
              className="flex items-center"
            >
              <img src={brandingLogoUrl(logo)} alt="" className="h-7 w-auto" />
            </Link>
          ) : (
            <Link
              to="/my-portal"
              aria-label={branding.site_name}
              className="text-base font-semibold text-foreground"
            >
              {branding.site_name}
            </Link>
          )}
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

      <footer className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
        <span>
          © {new Date().getFullYear()}, {branding.site_name}.
        </span>
        <span className="hidden sm:inline">
          <Trans message="Purchases stay tied to your verified email." />
        </span>
        <Link
          to="/my-portal/tickets"
          className="inline-flex shrink-0 items-center gap-1.5 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LifeBuoyIcon className="size-4" aria-hidden="true" />
          <Trans message="Support" />
        </Link>
      </footer>
    </div>
  );
}
