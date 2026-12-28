import {useAuth} from '@common/auth/use-auth';
import {useLogout} from '@common/auth/requests/use-logout';
import {DashboardLayoutContext} from '@common/ui/dashboard/dashboard-layout-context';
import {useNavigate} from '@common/ui/navigation/use-navigate';
import {Dropdown} from '@shadcn/dropdown/dropdown';
import {Badge} from '@ui/badge/badge';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {useMediaQuery} from '@ui/utils/hooks/use-media-query';
import {
  ArrowLeftIcon,
  LifeBuoyIcon,
  LogInIcon,
  LogOutIcon,
  MailIcon,
  MessageSquareIcon,
  SettingsIcon,
  UserIcon,
  UserPlusIcon,
} from 'lucide-react';
import {use} from 'react';
import {useLocation} from 'react-router';
import {portalLibraryItems} from './portal-nav-items';
import type {PortalSection} from './portal-section';
import {useOwnsPortalStore} from './use-owns-portal-store';

export type PortalBottomNavProps = {
  mode: 'auth' | 'guest';
  email?: string;
  activeSection: PortalSection;
  onSectionChange: (section: PortalSection) => void;
};

/**
 * Buyer-library bottom navigation (compact/mobile only). Mirrors the
 * seller `MobileBottomNavbar` anatomy — labelled `nav`, `border-t`,
 * `bg-background`, safe-area padding, 12px labels, active tab
 * `font-semibold text-foreground` — but portal sections are `?section=`
 * query params, so items call `onSectionChange` instead of linking.
 * Seven tabs max: the six library destinations plus Account. Tickets is
 * reachable through the Account menu.
 */
export function PortalBottomNavbar({
  mode,
  email,
  activeSection,
  onSectionChange,
}: PortalBottomNavProps) {
  const {trans} = useTrans();
  const layoutContext = use(DashboardLayoutContext);
  // Inside PortalLibraryLayout the dashboard layout context owns the
  // 1024px gate; MyPortalShell has no layout root, so fall back to the
  // same media query there.
  const compactQuery = useMediaQuery('(max-width: 1024px)');
  const isMobileMode = layoutContext
    ? layoutContext.isMobileMode
    : (compactQuery ?? false);
  const {pathname} = useLocation();
  const ticketsActive = pathname.startsWith('/myportal/tickets');

  if (!isMobileMode) return null;

  const items = portalLibraryItems();

  return (
    <nav
      aria-label={trans(message('Portal navigation'))}
      className="sticky bottom-0 z-20 flex shrink-0 items-stretch justify-between gap-0 border-t border-border bg-background px-0.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      {items.map(item => {
        const Icon = item.icon;
        const isActive = !ticketsActive && activeSection === item.section;
        return (
          <button
            key={item.section}
            type="button"
            title={trans(message(item.label))}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSectionChange(item.section)}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 min-h-11 py-1.5 text-muted-foreground',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
              '[&_svg]:size-5',
              isActive && 'font-semibold text-foreground',
            )}
          >
            <Icon aria-hidden />
            <span className="w-full text-center mobile-nav-label [overflow-wrap:anywhere]">
              <Trans message={item.shortLabel} />
            </span>
          </button>
        );
      })}
      <PortalAccountTab
        mode={mode}
        email={email}
        onSectionChange={onSectionChange}
      />
    </nav>
  );
}

function PortalAccountTab({
  mode,
  email,
  onSectionChange,
}: {
  mode: 'auth' | 'guest';
  email?: string;
  onSectionChange: (section: PortalSection) => void;
}) {
  const {user} = useAuth();
  const ownsStore = useOwnsPortalStore(user?.id);
  const navigate = useNavigate();
  const logout = useLogout();
  const hasUnreadNotif = !!user?.unread_notifications_count;
  const registerHref = email
    ? `/register?email=${encodeURIComponent(email)}`
    : '/register';

  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        className={cn(
          'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 min-h-11 rounded-button py-1.5 text-muted-foreground',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
          '[&_svg]:size-5',
        )}
      >
        <UserIcon aria-hidden="true" />
        {hasUnreadNotif ? (
          <Badge className="-top-0.5" right="right-1">
            {user?.unread_notifications_count}
          </Badge>
        ) : null}
        <span className="w-full text-center mobile-nav-label [overflow-wrap:anywhere]">
          <Trans message="Account" />
        </span>
      </Dropdown.Trigger>
      <Dropdown.Content side="top" align="center">
        {mode === 'auth' && ownsStore ? (
          <Dropdown.Item onClick={() => navigate('/dashboard')}>
            <ArrowLeftIcon />
            <Trans message="Back to seller dashboard" />
          </Dropdown.Item>
        ) : null}
        <Dropdown.Item onClick={() => navigate('/myportal/tickets')}>
          <LifeBuoyIcon />
          <Trans message="Tickets" />
        </Dropdown.Item>
        <Dropdown.Item onClick={() => navigate('/myportal/messages')}>
          <MessageSquareIcon />
          <Trans message="Messages" />
        </Dropdown.Item>
        <Dropdown.Item onClick={() => onSectionChange('settings')}>
          <SettingsIcon />
          <Trans message="Account settings" />
        </Dropdown.Item>
        {mode === 'auth' ? (
          <Dropdown.Item
            onClick={() => {
              logout.mutate();
            }}
          >
            <LogOutIcon />
            <Trans message="Log out" />
          </Dropdown.Item>
        ) : (
          <>
            <Dropdown.Item onClick={() => navigate(registerHref)}>
              <UserPlusIcon />
              <Trans message="Create account" />
            </Dropdown.Item>
            <Dropdown.Item onClick={() => navigate('/login')}>
              <LogInIcon />
              <Trans message="Login" />
            </Dropdown.Item>
            <Dropdown.Item
              onClick={() =>
                navigate('/myportal', {state: {forceRecovery: true}})
              }
            >
              <MailIcon />
              <Trans message="Switch email" />
            </Dropdown.Item>
          </>
        )}
      </Dropdown.Content>
    </Dropdown.Root>
  );
}
