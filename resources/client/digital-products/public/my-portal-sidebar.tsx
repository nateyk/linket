import {useLogout} from '@common/auth/requests/use-logout';
import {auth} from '@common/auth/use-auth';
import {DashboardLayoutContext} from '@common/ui/dashboard/dashboard-layout-context';
import {Sidebar} from '@common/ui/dashboard/sidebar';
import {Logo} from '@common/ui/navigation/navbar/logo';
import {Avatar} from '@shadcn/avatar/avatar';
import {Button} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {useIsDarkMode} from '@ui/themes/use-is-dark-mode';
import darkMark from '../../../../brand/symbol/linket-mark-dark.svg';
import lightMark from '../../../../brand/symbol/linket-mark-light.svg';
import {
  ArrowLeftIcon,
  LifeBuoyIcon,
  LogInIcon,
  LogOutIcon,
  MailIcon,
  MessageSquareIcon,
  SettingsIcon,
  UserPlusIcon,
  XIcon,
} from 'lucide-react';
import {use, type ReactNode} from 'react';
import {Link, useLocation} from 'react-router';
import {portalLibraryItems} from './portal-nav-items';
import type {PortalSection} from './portal-section';
import {useOwnsPortalStore} from './use-owns-portal-store';

/** @deprecated Use PortalSection — kept for older imports. */
export type PortalNavSection = PortalSection;

/**
 * Buyer-library sidebar. Uses the same Sidebar primitives as Account Settings
 * for chrome only — does not import or share account-settings modules/routes.
 */
export function PortalSidebar({
  mode,
  email,
  activeSection,
  onSectionChange,
}: {
  mode: 'auth' | 'guest';
  email?: string;
  activeSection: PortalSection;
  onSectionChange: (section: PortalSection) => void;
}) {
  const {isMobileMode, leftSidebar} = use(DashboardLayoutContext);
  const {trans} = useTrans();
  const isDarkMode = useIsDarkMode();
  const {pathname} = useLocation();
  const ticketsActive = pathname.startsWith('/myportal/tickets');
  const logout = useLogout();
  const user = auth.user;
  const displayEmail = email || user?.email || undefined;
  const displayName = user?.name || displayEmail?.split('@')[0] || 'Guest';
  const avatarUrl = user?.image ?? null;
  const registerHref = displayEmail
    ? `/register?email=${encodeURIComponent(displayEmail)}`
    : '/register';

  const ownsStore = useOwnsPortalStore(user?.id);
  const libraryItems = portalLibraryItems();

  return (
    <Sidebar.Root
      collapsible="icon"
      width="w-54"
      className="data-[variant=floating]:bg-background/60 dark:data-[variant=floating]:bg-card/60"
    >
      <Sidebar.Header className="gap-0 p-0">
        <Sidebar.Item className="flex min-h-14 items-center justify-between gap-2 border-b border-border px-4 py-1 group-data-[collapsible=icon]:justify-center">
          {isMobileMode || leftSidebar.status !== 'collapsed' ? (
            <Logo
              color="auto"
              logoType="wide"
              className="h-8 max-w-32 object-contain"
              url="/myportal"
            />
          ) : (
            <Logo
              color="auto"
              logoType="compact"
              compactFallback={isDarkMode ? lightMark : darkMark}
              className="size-8 object-contain"
              url="/myportal"
            />
          )}
          {isMobileMode ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label={trans({message: 'Close navigation'})}
              onClick={() => leftSidebar.setStatus('collapsed')}
            >
              <XIcon aria-hidden />
            </Button>
          ) : null}
        </Sidebar.Item>
        <div className="flex items-center gap-3 px-4 py-3 group-data-[collapsible=icon]:hidden">
          <Avatar.Root className="size-9 shrink-0">
            {avatarUrl ? <Avatar.Image src={avatarUrl} alt="" /> : null}
            <Avatar.ColorFallback className="text-sm font-semibold">
              {displayName}
            </Avatar.ColorFallback>
          </Avatar.Root>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={displayName}>
              {displayName}
            </p>
            {displayEmail ? (
              <p
                className="truncate text-xs text-muted-foreground"
                title={displayEmail}
              >
                {displayEmail}
              </p>
            ) : null}
          </div>
        </div>
      </Sidebar.Header>

      <Sidebar.Content>
        <Sidebar.Group>
          <Sidebar.GroupLabel>
            <Trans message="Library" />
          </Sidebar.GroupLabel>
          <Sidebar.GroupContent>
            <Sidebar.Menu>
              {libraryItems.map(item => {
                const ItemIcon = item.icon;
                return (
                  <Sidebar.MenuItem key={item.section}>
                    <Sidebar.MenuButton
                      icon={<ItemIcon aria-hidden />}
                      aria-current={
                        !ticketsActive && activeSection === item.section
                          ? 'page'
                          : undefined
                      }
                      onClick={() => onSectionChange(item.section)}
                    >
                      <Trans message={item.label} />
                    </Sidebar.MenuButton>
                  </Sidebar.MenuItem>
                );
              })}
            </Sidebar.Menu>
          </Sidebar.GroupContent>
        </Sidebar.Group>

        <Sidebar.Group>
          <Sidebar.GroupLabel>
            <Trans message="Account" />
          </Sidebar.GroupLabel>
          <Sidebar.GroupContent>
            <Sidebar.Menu>
              {mode === 'auth' && ownsStore ? (
                <Sidebar.MenuItem>
                  <Sidebar.MenuButton
                    render={<Link to="/dashboard" />}
                    icon={<ArrowLeftIcon aria-hidden />}
                  >
                    <Trans message="Back to seller dashboard" />
                  </Sidebar.MenuButton>
                </Sidebar.MenuItem>
              ) : null}
              <Sidebar.MenuItem>
                <Sidebar.MenuButton
                  render={<Link to="/myportal/messages" />}
                  icon={<MessageSquareIcon aria-hidden />}
                  aria-current={
                    pathname.startsWith('/myportal/messages') ? 'page' : undefined
                  }
                >
                  <Trans message="Messages" />
                </Sidebar.MenuButton>
              </Sidebar.MenuItem>
              <Sidebar.MenuItem>
                <Sidebar.MenuButton
                  render={<Link to="/myportal/tickets" />}
                  icon={<LifeBuoyIcon aria-hidden />}
                  aria-current={ticketsActive ? 'page' : undefined}
                >
                  <Trans message="Tickets" />
                </Sidebar.MenuButton>
              </Sidebar.MenuItem>
              <Sidebar.MenuItem>
                <Sidebar.MenuButton
                  icon={<SettingsIcon aria-hidden />}
                  aria-current={
                    activeSection === 'settings' ? 'page' : undefined
                  }
                  onClick={() => onSectionChange('settings')}
                >
                  <Trans message="Account settings" />
                </Sidebar.MenuButton>
              </Sidebar.MenuItem>
              {mode === 'auth' ? (
                <Sidebar.MenuItem>
                  <Sidebar.MenuButton
                    icon={<LogOutIcon aria-hidden />}
                    onClick={() => logout.mutate()}
                  >
                    <Trans message="Log out" />
                  </Sidebar.MenuButton>
                </Sidebar.MenuItem>
              ) : (
                <>
                  <Sidebar.MenuItem>
                    <Sidebar.MenuButton
                      render={<Link to={registerHref} />}
                      icon={<UserPlusIcon aria-hidden />}
                    >
                      <Trans message="Create account" />
                    </Sidebar.MenuButton>
                  </Sidebar.MenuItem>
                  <Sidebar.MenuItem>
                    <Sidebar.MenuButton
                      render={<Link to="/login" />}
                      icon={<LogInIcon aria-hidden />}
                    >
                      <Trans message="Login" />
                    </Sidebar.MenuButton>
                  </Sidebar.MenuItem>
                  <Sidebar.MenuItem>
                    <Sidebar.MenuButton
                      render={
                        <Link to="/myportal" state={{forceRecovery: true}} />
                      }
                      icon={<MailIcon aria-hidden />}
                    >
                      <Trans message="Switch email" />
                    </Sidebar.MenuButton>
                  </Sidebar.MenuItem>
                </>
              )}
            </Sidebar.Menu>
          </Sidebar.GroupContent>
        </Sidebar.Group>
      </Sidebar.Content>
    </Sidebar.Root>
  );
}

/** @deprecated Use PortalSidebar + PortalSectionLayout inside PortalLibraryLayout. */
export function PortalAccountLayout({
  mode,
  email,
  activeSection,
  onSectionChange,
  children,
}: {
  mode: 'auth' | 'guest';
  email?: string;
  activeSection: PortalSection;
  onSectionChange: (section: PortalSection) => void;
  children: ReactNode;
}) {
  return (
    <>
      <PortalSidebar
        mode={mode}
        email={email}
        activeSection={activeSection}
        onSectionChange={onSectionChange}
      />
      {children}
    </>
  );
}
