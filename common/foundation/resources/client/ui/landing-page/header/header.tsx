'use client';

import {useAuth} from '@common/auth/use-auth';
import {Logo} from '@common/ui/navigation/navbar/logo';
import {NavbarAuthUser} from '@common/ui/navigation/navbar/navbar-auth-user';
import {NavbarColorSchemeToggle} from '@common/ui/navigation/navbar/navbar-color-scheme-toggle';
import {Button, LinkButton} from '@shadcn/button/button';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from '@shadcn/navigation-menu';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@shadcn/sheet/sheet';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {useSettings} from '@ui/settings/use-settings';
import {cn} from '@ui/utils/cn';
import {
  ArrowLeftIcon,
  ChevronRightIcon,
  CompassIcon,
  LayoutDashboardIcon,
  LayersIcon,
  MenuIcon,
  MessageSquareIcon,
  TagIcon,
  XIcon,
} from 'lucide-react';
import {
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import {Link, useLocation} from 'react-router';
import {buildHeaderNavItems} from './linket-nav-links';
import {MegaMenu} from './mega-menu';

const navGroups = buildHeaderNavItems();

function resolveHashId(href: string): string | null {
  if (href.startsWith('#')) return href.slice(1);
  if (href.startsWith('/#')) return href.slice(2);
  return null;
}

export function Header() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeMobileMenu, setActiveMobileMenu] = useState<string | null>(null);
  const [activeFeatureSection, setActiveFeatureSection] = useState('sell');
  const pendingMobileMenuFocus = useRef<'back' | 'trigger' | null>(null);
  const mobileGroupTriggerIdRef = useRef<string | null>(null);
  const mobileBackButtonRef = useRef<HTMLButtonElement | null>(null);
  const {isLoggedIn, getRedirectUri} = useAuth();
  const {branding, registration} = useSettings();
  const {trans} = useTrans();
  const location = useLocation();
  const localizedGuide = location.pathname.startsWith('/am/features/');
  const signInPath = localizedGuide ? '/login?lang=am' : '/login';
  const registrationPath = localizedGuide ? '/register?lang=am' : '/register';


  useEffect(() => {
    if (!isOpen) {
      pendingMobileMenuFocus.current = null;
      return;
    }

    if (pendingMobileMenuFocus.current === 'back' && activeMobileMenu) {
      mobileBackButtonRef.current?.focus();
    } else if (
      pendingMobileMenuFocus.current === 'trigger' &&
      !activeMobileMenu
    ) {
      const triggerId = mobileGroupTriggerIdRef.current;
      if (triggerId) document.getElementById(triggerId)?.focus();
    }

    pendingMobileMenuFocus.current = null;
  }, [activeMobileMenu, isOpen]);

  // Section links from other routes ("/pricing", "/contact", "/blog") land on
  // "/#…". The browser's fragment scroll races React's render of the landing
  // sections and the router's scroll restoration — keep aiming until settled.
  useEffect(() => {
    if (window.location.pathname !== '/' || !window.location.hash) return;
    const id = window.location.hash.slice(1);
    if (!id) return;

    let stopped = false;
    let attempts = 0;
    let settledFrames = 0;
    const userGaveInput = () => {
      stopped = true;
    };
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(type =>
      window.addEventListener(type, userGaveInput, {passive: true}),
    );

    const scrollToTarget = () => {
      if (stopped) return;
      const target = document.getElementById(id);
      if (target) {
        const scrollMargin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
        const wanted = target.getBoundingClientRect().top + window.scrollY - scrollMargin;
        if (Math.abs(window.scrollY - wanted) > 8) {
          target.scrollIntoView({block: 'start'});
          settledFrames = 0;
        } else if (++settledFrames > 45) {
          return;
        }
      }
      if (++attempts < 600) requestAnimationFrame(scrollToTarget);
    };
    scrollToTarget();

    return () => {
      stopped = true;
      ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(type =>
        window.removeEventListener(type, userGaveInput),
      );
    };
  }, []);

  const navigateToAnchor = (
    href: string,
    e?: MouseEvent<HTMLAnchorElement>,
  ) => {
    const hashId = resolveHashId(href);
    if (!hashId || e?.metaKey || e?.ctrlKey || e?.shiftKey || e?.altKey) return;

    const target = document.getElementById(hashId);
    if (location.pathname === '/' && target) {
      e?.preventDefault();
      target.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 'auto'
          : 'smooth',
        block: 'start',
      });
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      return;
    }

    // Cross-page fragments use normal document navigation, including from
    // the independently mounted header on server-rendered feature pages.
  };

  const isRouteActive = (href?: string) => {
    if (!href) return false;
    return (
      location.pathname === href ||
      (href !== '/' && location.pathname.startsWith(`${href}/`))
    );
  };

  const dashboardPath = getRedirectUri();
  const registrationDisabled = Boolean(registration?.disable);
  const activeMobileGroup = navGroups.find(
    group => group.id === activeMobileMenu,
  );
  const featureSections =
    navGroups.find(group => group.id === 'product')?.menu ?? [];
  const activeMobileSections =
    activeMobileGroup?.id === 'product'
      ? (activeMobileGroup.menu?.filter(
          section => section.id === activeFeatureSection,
        ) ?? [])
      : (activeMobileGroup?.menu ?? []);

  const closeMobileMenu = () => {
    pendingMobileMenuFocus.current = null;
    setIsOpen(false);
    setActiveMobileMenu(null);
  };

  const openMobileMenu = (groupId: string) => {
    mobileGroupTriggerIdRef.current = `mobile-nav-trigger-${groupId}`;
    pendingMobileMenuFocus.current = 'back';
    if (groupId === 'product') setActiveFeatureSection('sell');
    setActiveMobileMenu(groupId);
  };

  const returnToMobileRoot = () => {
    pendingMobileMenuFocus.current = 'trigger';
    setActiveMobileMenu(null);
  };

  const handleFeatureTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex =
      (currentIndex + direction + featureSections.length) %
      featureSections.length;
    const nextSection = featureSections[nextIndex];
    if (!nextSection) return;
    setActiveFeatureSection(nextSection.id);
    document.getElementById(`mobile-feature-tab-${nextSection.id}`)?.focus();
  };

  return (
    <header
      data-slot="public-header"
      className="sticky top-0 z-50 w-full border-b border-border bg-background text-foreground"
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left: Brand + Desktop Navigation */}
        <div className="flex items-center gap-6">
          <Logo className="h-8" url="/" />

          <NavigationMenu
            aria-label={trans({message: 'Main navigation'})}
            className="hidden lg:flex"
          >
            <NavigationMenuList>
              {navGroups.map(group => {
                if (group.menu?.length) {
                  return (
                    <NavigationMenuItem key={group.id}>
                      <NavigationMenuTrigger>
                        <Trans {...group.label} />
                      </NavigationMenuTrigger>
                      <NavigationMenuContent align="start">
                        <MegaMenu
                          sections={group.menu}
                          ariaLabel={trans(group.label)}
                          onItemNavigate={navigateToAnchor}
                        />
                      </NavigationMenuContent>
                    </NavigationMenuItem>
                  );
                }

                if (!group.href) return null;
                const active = group.isRoute && isRouteActive(group.href);

                return (
                  <NavigationMenuItem key={group.id}>
                    {group.isRoute ? (
                      <NavigationMenuLink
                        render={<Link to={group.href} />}
                        aria-current={active ? 'page' : undefined}
                        className={cn(active && 'bg-accent text-foreground')}
                      >
                        <Trans {...group.label} />
                      </NavigationMenuLink>
                    ) : (
                      <NavigationMenuLink
                        href={group.href}
                        onClick={e => navigateToAnchor(group.href!, e)}
                      >
                        <Trans {...group.label} />
                      </NavigationMenuLink>
                    )}
                  </NavigationMenuItem>
                );
              })}
            </NavigationMenuList>
          </NavigationMenu>
        </div>

        {/* Right: Desktop Theme + Auth Actions */}
        <div className="hidden items-center gap-2 lg:flex">
          <NavbarColorSchemeToggle />
          {isLoggedIn ? (
            <>
              <LinkButton variant="outline" to={dashboardPath}>
                <LayoutDashboardIcon data-icon="inline-start" />
                <Trans message="Dashboard" />
              </LinkButton>
              <NavbarAuthUser variant="wide" />
            </>
          ) : (
            <>
              <LinkButton variant="ghost" to={signInPath} reloadDocument>
                <Trans message="Sign in" />
              </LinkButton>
              {!registrationDisabled && (
                <LinkButton variant="default" color="primary" to={registrationPath} reloadDocument>
                  <Trans message="Start free" />
                </LinkButton>
              )}
            </>
          )}
        </div>

        {/* Mobile Actions & Half-Slide Drawer */}
        <div className="flex items-center gap-1 lg:hidden">
          <NavbarColorSchemeToggle />
          <Sheet
            open={isOpen}
            onOpenChange={open => {
              setIsOpen(open);
              if (!open) {
                pendingMobileMenuFocus.current = null;
                setActiveMobileMenu(null);
              }
            }}
          >
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={trans({message: 'Open navigation menu'})}
                />
              }
            >
              <MenuIcon />
            </SheetTrigger>
            <SheetContent
              side="right"
              className="flex w-4/5 max-w-xs flex-col gap-0 overflow-hidden p-0 sm:max-w-sm [&>button]:hidden"
            >
              <SheetHeader className="border-b border-border px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex [&>a]:flex [&>a]:min-h-11 [&>a]:items-center">
                    <Logo className="h-7" url="/" />
                  </span>
                  <SheetTitle className="sr-only">
                    {branding.site_name}
                  </SheetTitle>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-10"
                    onClick={() => setIsOpen(false)}
                    aria-label={trans({message: 'Close menu'})}
                  >
                    <XIcon />
                  </Button>
                </div>
              </SheetHeader>

              <div className="flex-1 overflow-y-auto px-3 py-4">
                <nav
                  aria-label={trans({message: 'Mobile navigation'})}
                  className="flex flex-col gap-3"
                >
                  {activeMobileGroup ? (
                    <div className="flex flex-col gap-3">
                      <div className="flex min-h-11 items-center gap-2">
                        <Button
                          ref={mobileBackButtonRef}
                          type="button"
                          variant="ghost"
                          className="min-h-11 shrink-0 gap-2 px-2 text-sm font-medium"
                          onClick={returnToMobileRoot}
                        >
                          <ArrowLeftIcon
                            className="size-4"
                            aria-hidden="true"
                          />
                          <Trans message="Back" />
                        </Button>
                        <h2 className="text-base font-semibold text-foreground">
                          <Trans {...activeMobileGroup.label} />
                        </h2>
                      </div>

                      {activeMobileGroup.id === 'product' && (
                        <div
                          role="tablist"
                          aria-label={trans(activeMobileGroup.label)}
                          className="grid grid-cols-2 gap-1 rounded-card-sm bg-muted p-1"
                        >
                          {featureSections.map((section, index) => (
                            <button
                              key={section.id}
                              id={`mobile-feature-tab-${section.id}`}
                              type="button"
                              role="tab"
                              aria-selected={
                                activeFeatureSection === section.id
                              }
                              aria-controls="mobile-feature-panel"
                              tabIndex={
                                activeFeatureSection === section.id ? 0 : -1
                              }
                              className={cn(
                                'min-h-11 rounded-card-sm px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-foreground focus-visible:outline-solid',
                                activeFeatureSection === section.id
                                  ? 'bg-background text-foreground shadow-sm'
                                  : 'text-muted-foreground hover:bg-background/70 hover:text-foreground',
                              )}
                              onClick={() =>
                                setActiveFeatureSection(section.id)
                              }
                              onKeyDown={event =>
                                handleFeatureTabKeyDown(event, index)
                              }
                            >
                              {section.label && <Trans {...section.label} />}
                            </button>
                          ))}
                        </div>
                      )}

                      <div
                        id={
                          activeMobileGroup.id === 'product'
                            ? 'mobile-feature-panel'
                            : undefined
                        }
                        role={
                          activeMobileGroup.id === 'product'
                            ? 'tabpanel'
                            : undefined
                        }
                        aria-labelledby={
                          activeMobileGroup.id === 'product'
                            ? `mobile-feature-tab-${activeFeatureSection}`
                            : undefined
                        }
                        tabIndex={
                          activeMobileGroup.id === 'product' ? 0 : undefined
                        }
                      >
                        <MegaMenu
                          sections={activeMobileSections}
                          mobile
                          onDismiss={closeMobileMenu}
                          onItemNavigate={navigateToAnchor}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {navGroups.map(group => {
                        const active =
                          group.isRoute && isRouteActive(group.href);
                        const RowIcon =
                          group.id === 'product'
                            ? LayersIcon
                            : group.id === 'resources'
                              ? CompassIcon
                              : group.id === 'pricing'
                                ? TagIcon
                                : MessageSquareIcon;
                        const linkClassName = cn(
                          'flex min-h-12 items-center gap-3 rounded-card-sm border border-border bg-background px-3 py-2.5 text-sm font-semibold text-foreground no-underline transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-foreground focus-visible:outline-solid',
                          active && 'border-primary/30 bg-accent',
                        );
                        const inner = (
                          <>
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-card-sm bg-muted text-foreground">
                              <RowIcon className="size-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0 flex-1 text-start">
                              <Trans {...group.label} />
                            </span>
                            {group.menu?.length ? (
                              <ChevronRightIcon
                                className="size-4 shrink-0 text-muted-foreground"
                                aria-hidden="true"
                              />
                            ) : null}
                          </>
                        );

                        if (group.menu?.length) {
                          return (
                            <button
                              key={group.id}
                              id={`mobile-nav-trigger-${group.id}`}
                              type="button"
                              className={linkClassName}
                              onClick={() => openMobileMenu(group.id)}
                            >
                              {inner}
                            </button>
                          );
                        }

                        if (!group.href) return null;

                        return group.isRoute ? (
                          <Link
                            key={group.id}
                            to={group.href}
                            aria-current={active ? 'page' : undefined}
                            className={linkClassName}
                            onClick={closeMobileMenu}
                          >
                            {inner}
                          </Link>
                        ) : (
                          <a
                            key={group.id}
                            href={group.href}
                            className={linkClassName}
                            onClick={e => {
                              closeMobileMenu();
                              setTimeout(
                                () => navigateToAnchor(group.href!, e),
                                120,
                              );
                            }}
                          >
                            {inner}
                          </a>
                        );
                      })}
                    </div>
                  )}
                </nav>
              </div>

              <div className="flex flex-col gap-2 border-t border-border bg-muted/40 p-4">
                {isLoggedIn ? (
                  <LinkButton
                    size="lg"
                    to={dashboardPath}
                    className="w-full"
                    onClick={closeMobileMenu}
                  >
                    <LayoutDashboardIcon data-icon="inline-start" />
                    <Trans message="Dashboard" />
                  </LinkButton>
                ) : (
                  <div
                    className={cn(
                      'grid gap-2',
                      registrationDisabled ? 'grid-cols-1' : 'grid-cols-2',
                    )}
                  >
                    <LinkButton
                      variant="outline"
                      size="lg"
                      to={signInPath}
                      reloadDocument
                      onClick={closeMobileMenu}
                    >
                      <Trans message="Sign in" />
                    </LinkButton>
                    {!registrationDisabled && (
                      <LinkButton
                        size="lg"
                        to={registrationPath}
                        reloadDocument
                        onClick={closeMobileMenu}
                      >
                        <Trans message="Start free" />
                      </LinkButton>
                    )}
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
