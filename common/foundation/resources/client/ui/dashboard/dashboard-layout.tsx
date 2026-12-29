import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {Button} from '@shadcn/button/button';
import {Tooltip} from '@shadcn/tooltip/tooltip';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {ToggleLeftSidebarIcon} from '@ui/icons/toggle-left-sidebar-icon';
import {ToggleRightSidebarIcon} from '@ui/icons/toggle-right-sidebar-icon';
import {cn} from '@ui/utils/cn';
import {CheckCheckIcon, XIcon} from 'lucide-react';
import {ComponentProps, ComponentPropsWithoutRef, ReactNode, use} from 'react';
import {
  DashboardLayoutContext,
  DashboardLayoutContextProvider,
  DashboardSectionVariant,
  DashboardSidebarStatus,
} from './dashboard-layout-context';

interface DashboardLayoutProps extends ComponentPropsWithoutRef<'div'> {
  name: string;
  defaultLeftSidebarStatus?: DashboardSidebarStatus;
  defaultRightSidebarStatus?: DashboardSidebarStatus;
  defaultSectionVariant?: DashboardSectionVariant;
}
function Root({
  children,
  name,
  className,
  defaultLeftSidebarStatus,
  defaultRightSidebarStatus,
  defaultSectionVariant,
  ...domProps
}: DashboardLayoutProps) {
  return (
    <DashboardLayoutContextProvider
      name={name}
      defaultLeftSidebarStatus={defaultLeftSidebarStatus}
      defaultRightSidebarStatus={defaultRightSidebarStatus}
      defaultSectionVariant={defaultSectionVariant}
    >
      {({isMobileMode}) => (
        <div
          {...domProps}
          className={cn(
            // Keep positioned controls visible at the outer shell boundary.
            // Individual content sections own their scrolling and clipping.
            'group/dashboard-layout relative isolate flex h-screen flex-col overflow-clip bg-background text-foreground supports-[height:100dvh]:h-dvh',
            !isMobileMode &&
              'has-data-[variant=floating]:gap-2 has-data-[variant=floating]:p-2 light:has-data-[variant=floating]:bg-muted light:has-data-[variant=inset]:bg-muted',
            className,
          )}
        >
          {children}
        </div>
      )}
    </DashboardLayoutContextProvider>
  );
}

function Content({className, ...props}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="dashboard-content"
      className={cn(
        'flex min-h-0 flex-1 has-data-[variant=floating]:gap-2',
        className,
      )}
      {...props}
    />
  );
}

function Navbar({
  className,
  variant: propsVariant,
  ...props
}: ComponentProps<'header'> & {
  variant?: Omit<DashboardSectionVariant, 'floating'>;
}) {
  const {defaultSectionVariant} = use(DashboardLayoutContext);
  const variant =
    propsVariant ??
    (defaultSectionVariant === 'floating' ? 'inset' : defaultSectionVariant);
  return (
    <header
      data-slot="navbar"
      data-variant={variant}
      className={cn(
        'flex min-h-12 shrink-0 items-center gap-4 px-2',
        className,
        variant === 'default' && 'border-b bg-background py-2',
      )}
      {...props}
    />
  );
}

type SectionProps = useRender.ComponentProps<'section'> & {
  variant?: DashboardSectionVariant;
};
function Section({
  className,
  variant: propsVariant,
  render,
  ...props
}: SectionProps) {
  const {defaultSectionVariant, isMobileMode} = use(DashboardLayoutContext);
  const variant = propsVariant ?? defaultSectionVariant;
  return useRender({
    defaultTagName: 'section',
    props: mergeProps<'section'>(
      {
        className: cn(
          'flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background [--section-spacing:--spacing(4)] md:[--section-spacing:--spacing(6)]',
          variant === 'floating' &&
            !isMobileMode &&
            'rounded-card bg-card shadow-sm ring-1 ring-border/60',
          className,
        ),
      },
      props,
    ),
    render,
    state: {
      slot: 'dashboard-section',
      variant,
    },
  });
}

function MainSection({className, ...props}: SectionProps) {
  return <Section className={cn('flex-1', className)} {...props} />;
}

function SectionHeader({className, ...props}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="section-header"
      className={cn(
        'flex h-14 w-full min-w-0 shrink-0 items-center gap-2 border-b border-border px-(--section-spacing) **:data-[slot="sidebar-toggle-button"]:-ms-1 max-sm:gap-1.5 max-sm:px-2',
        className,
      )}
      {...props}
    />
  );
}

function SectionTitle({
  className,
  render,
  ...props
}: useRender.ComponentProps<'div'>) {
  return useRender({
    defaultTagName: 'div',
    props: mergeProps<'div'>(
      {
        className: cn(
          'flex min-w-0 flex-1 items-center gap-1 truncate',
          className,
        ),
      },
      props,
    ),
    render,
    state: {
      slot: 'section-title',
    },
  });
}

function SectionContent({className, ...props}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="section-content"
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-(--section-spacing) overflow-y-auto overscroll-y-contain p-(--section-spacing) has-[>[data-slot="section-scroll-container"]]:overflow-hidden',
        className,
      )}
      {...props}
    />
  );
}

function SectionContentHeader({className, ...props}: ComponentProps<'div'>) {
  return (
    <div
      data-slot="section-content-header"
      className={cn('flex shrink-0 flex-wrap items-center gap-3', className)}
      {...props}
    />
  );
}

function SectionScrollContainer({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="section-scroll-container"
      className={cn(
        '-mx-(--section-spacing) min-h-0 flex-1 scrollbar-thumb-foreground/20 scrollbar-track-transparent overflow-y-auto overscroll-y-contain px-(--section-spacing)',
        className,
      )}
    >
      {children}
    </div>
  );
}

function SidebarToggle({
  sidebar: sidebarName = 'left',
  children,
}: {
  sidebar?: 'left' | 'right';
  children?: ReactNode;
}) {
  const ctx = use(DashboardLayoutContext);
  const {trans} = useTrans();
  if (!ctx) return null;
  const sidebar = sidebarName === 'left' ? ctx.leftSidebar : ctx.rightSidebar;

  const defaultIcon =
    sidebarName === 'left' ? (
      <ToggleLeftSidebarIcon />
    ) : (
      <ToggleRightSidebarIcon />
    );

  // one descriptor feeds both the accessible name and the tooltip so the
  // button can never be announced differently from what it shows (A-03)
  const label =
    sidebar.status === 'collapsed'
      ? message('Expand sidebar')
      : message('Collapse sidebar');

  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        data-slot="sidebar-toggle-button"
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="max-sm:size-11"
            aria-label={trans(label)}
            aria-expanded={sidebar.status === 'expanded'}
          />
        }
        onClick={() => sidebar.toggleStatus()}
      >
        {children || defaultIcon}
      </Tooltip.Trigger>
      <Tooltip.Content>
        <Trans {...label} />
      </Tooltip.Content>
    </Tooltip.Root>
  );
}

type FloatingActionsProps = {
  selectedItemsCount: number;
  children: ReactNode;
  onClear: () => void;
  onSelectAll?: () => void;
};
function FloatingActions({
  selectedItemsCount,
  children,
  onClear,
  onSelectAll,
}: FloatingActionsProps) {
  const {trans} = useTrans();
  return (
    <FloatindDrawer>
      <Button
        onClick={() => onClear()}
        variant="ghost"
        size="icon-sm"
        aria-label={trans(message('Clear selection'))}
      >
        <XIcon />
      </Button>
      <div className="me-auto min-w-0 font-medium">
        <Trans
          message="[one 1 item|other :count items] selected"
          values={{count: selectedItemsCount}}
        />
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {onSelectAll ? (
          <Tooltip.Root>
            <Tooltip.Trigger
              onClick={() => onSelectAll()}
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={trans(message('Select all'))}
                />
              }
            >
              <CheckCheckIcon />
            </Tooltip.Trigger>
            <Tooltip.Content>
              <Trans message="Select all" />
            </Tooltip.Content>
          </Tooltip.Root>
        ) : null}
        {children}
      </div>
    </FloatindDrawer>
  );
}

function FloatindDrawer({children}: {children: ReactNode}) {
  return (
    <div className="fixed inset-x-0 bottom-6 z-30 mx-auto flex w-max max-w-[calc(100vw-32px)] min-w-0 flex-wrap items-center gap-2 rounded-card border bg-background p-3 text-sm shadow-lg group-has-[[data-slot=mobile-bottom-navbar]]/dashboard-layout:bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] sm:min-w-110">
      {children}
    </div>
  );
}

function ContainedContent({children, className}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'mx-auto flex w-full max-w-6xl flex-col gap-4 md:py-6',
        className,
      )}
    >
      {children}
    </div>
  );
}

export const DashboardLayout = Object.assign(Root, {
  Root,
  Navbar,
  Content,
  Section,
  SectionHeader,
  SectionTitle,
  SectionContent,
  SectionContentHeader,
  SectionScrollContainer,
  MainSection,
  SidebarToggle,
  FloatingActions,
  FloatindDrawer,
  ContainedContent,
});
