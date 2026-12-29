import {CreateBiolinkDialog} from '@app/dashboard/stores/store-editor/create-biolink-dialog';
import {dashboardStoresListOptions, listStoresOptions} from '@app/dashboard/stores/stores-queries';
import {useDatatableRouteType} from '@app/dashboard/use-datatable-route-type';
import {Biolink} from '@app/gen/schemas/biolink';
import {Store} from '@app/gen/schemas/store';
type StoreBiolink = Biolink | Store;
import {StaticPageTitle} from '@common/seo/static-page-title';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {normalizeMediaUrl} from '@common/uploads/normalize-media-url';
import {Button} from '@shadcn/button/button';
import {Dialog} from '@shadcn/dialog/dialog';
import {Dropdown} from '@shadcn/dropdown/dropdown';
import {Empty} from '@shadcn/empty/empty';
import {Item} from '@shadcn/item/item';
import {BackendPagination} from '@shadcn/table/utils/table-pagination';
import {useTableQueryState} from '@shadcn/table/utils/use-table-query-state';
import {Tooltip} from '@shadcn/tooltip/tooltip';
import {useQuery} from '@tanstack/react-query';
import {PageErrorMessage} from '@common/http/errors/page-error-message';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {useWorkspaceStore} from '@common/workspace/workspace-store';
import {FormattedNumber} from '@ui/i18n/formatted-number';
import {Trans} from '@ui/i18n/trans';
import {message} from '@ui/i18n/message';
import {useTrans} from '@ui/i18n/use-trans';
import useClipboard from '@ui/utils/hooks/use-clipboard';
import {toast} from '@shadcn/toast/toast';
import {ignoreEventsFromPortal} from '@ui/utils/dom/ignore-events-from-portal';
import {removeProtocol} from '@ui/utils/urls/remove-protocol';
import {
  BarChart3Icon,
  CheckIcon,
  CopyIcon,
  EllipsisVerticalIcon,
  ExternalLinkIcon,
  InfoIcon,
  LayoutPanelTop,
  MousePointerClick,
  PencilIcon,
  PlusIcon,
} from 'lucide-react';
import {useState} from 'react';
import {useLocation, useNavigate} from 'react-router';

export function Component() {
  const {routeType} = useDatatableRouteType();
  const navigate = useNavigate();
  const {state} = useLocation();
  const {trans} = useTrans();
  const [createOpen, setCreateOpen] = useState(
    () => routeType === 'dashboard' && state?.openStoreCreation === true,
  );

  // Subscribe to workspace changes so we never reuse another workspace's list.
  useWorkspaceStore(state => state.activeWorkspace?.id);
  const {searchParams, setQueryState} = useTableQueryState({});
  const query = useQuery(
    routeType === 'dashboard'
      ? dashboardStoresListOptions(searchParams)
      : listStoresOptions(routeType, searchParams as any),
  );
  const items = query.data?.data ?? [];

  return (
    <DashboardLayout.MainSection>
      <StaticPageTitle>
        <Trans message="My Store" />
      </StaticPageTitle>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle render={<h1 />}>
          <Trans message="My Store" />
          <Tooltip.Root>
            <Tooltip.Trigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 text-muted-foreground"
                  aria-label={trans({message: 'Manage your public storefronts.'})}
                />
              }
            >
              <InfoIcon className="size-4" />
            </Tooltip.Trigger>
            <Tooltip.Content>
              <Trans message="Manage your public storefronts." />
            </Tooltip.Content>
          </Tooltip.Root>
        </DashboardLayout.SectionTitle>
        <CreateBiolinkDialog open={createOpen} onOpenChange={setCreateOpen}>
          <Dialog.Trigger render={<Button variant="default" color="primary" />}>
            <PlusIcon data-icon="inline-start" />
            <Trans message="New storefront" />
          </Dialog.Trigger>
        </CreateBiolinkDialog>
      </DashboardLayout.SectionHeader>

      <DashboardLayout.SectionContent>
        <DashboardLayout.SectionScrollContainer className="mx-0 px-0">
          {query.isPending && (
            <div role="status" className="mx-auto flex w-full max-w-5xl flex-col gap-3" aria-busy="true">
              <span className="sr-only"><Trans message="Loading storefronts" /></span>
              {[0, 1, 2].map(index => (
                <Skeleton key={index} className="h-16 w-full rounded-card" />
              ))}
            </div>
          )}
          {query.isError && !query.data && (
            <PageErrorMessage onRetry={() => query.refetch()} />
          )}
          {query.isError && query.data && (
            <div role="status" className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 py-2 text-sm text-muted-foreground">
              <Trans message="Unable to refresh storefronts" />
              <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
                <Trans message="Retry" />
              </Button>
            </div>
          )}
          {items.length > 0 && (
            <div className="mx-auto flex w-full max-w-5xl flex-col gap-3">
              <Item.Group>
                {items.map(biolink => (
                  <BiolinkCard
                    key={biolink.id}
                    biolink={biolink}
                    onClick={() =>
                      navigate(`/${routeType}/stores/${biolink.id}`)
                    }
                    onInsights={() =>
                      navigate(`/${routeType}/stores/${biolink.id}/insights`)
                    }
                  />
                ))}
              </Item.Group>
            </div>
          )}
          {query.data && (
            <BackendPagination
              response={query.data}
              onPageChange={page => setQueryState({page})}
              disabled={query.isFetching}
            />
          )}
          {query.isSuccess && items.length === 0 && <EmptyState />}
        </DashboardLayout.SectionScrollContainer>
      </DashboardLayout.SectionContent>
    </DashboardLayout.MainSection>
  );
}

function EmptyState() {
  return (
    <Empty.Root className="mx-auto min-h-96 max-w-2xl rounded-card border border-dashed">
      <Empty.Header className="max-w-md">
        <Empty.Media variant="icon">
          <LayoutPanelTop />
        </Empty.Media>
        <Empty.Title>
          <Trans message="No storefront yet" />
        </Empty.Title>
        <Empty.Description>
          <Trans message="Create a storefront to start selling your products and services." />
        </Empty.Description>
      </Empty.Header>
      <Empty.Content>
        <CreateBiolinkDialog>
          <Dialog.Trigger render={<Button variant="default" color="primary" />}>
            <PlusIcon data-icon="inline-start" />
            <Trans message="Create storefront" />
          </Dialog.Trigger>
        </CreateBiolinkDialog>
      </Empty.Content>
    </Empty.Root>
  );
}

type BiolinkCardProps = {
  biolink: StoreBiolink;
  onClick: () => void;
  onInsights: () => void;
};

export function BiolinkCard({biolink, onClick, onInsights}: BiolinkCardProps) {
  const [isCopied, copyToClipboard] = useClipboard(biolink.short_url);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const {trans} = useTrans();
  const avatarUrl = normalizeMediaUrl(biolink.profile_config?.avatar_url);
  const showAvatar = !!avatarUrl && failedAvatarUrl !== avatarUrl;
  const copyLabel = isCopied
    ? trans(message('Link copied'))
    : trans(message('Copy link'));

  const copyProfileLink = () => {
    copyToClipboard();
    toast.success(<Trans message="Copied to clipboard" />);
  };

  return (
    <Item.Root
      variant="outline"
      size="xs"
      role="listitem"
      className="flex-nowrap gap-2 border-border bg-card text-card-foreground transition-shadow duration-100 hover:shadow-sm motion-reduce:transition-none sm:gap-3"
      onClick={ignoreEventsFromPortal(e => {
        if (
          !(e.target as HTMLElement).closest(
            'a, button, input, [role="checkbox"]',
          )
        ) {
          onClick();
        }
      })}
    >
      <Item.Media
        align="center"
        className="size-10 overflow-hidden rounded-card-sm border bg-muted/40 text-muted-foreground"
      >
        {showAvatar ? (
          <img
            src={avatarUrl}
            alt=""
            loading="lazy"
            className="size-full object-cover"
            onError={() => setFailedAvatarUrl(avatarUrl)}
          />
        ) : (
          <LayoutPanelTop aria-hidden="true" />
        )}
      </Item.Media>
      <Item.Content className="gap-0">
        <Item.Row>
          <Item.Title>
            <button
              type="button"
              onClick={onClick}
              aria-label={trans(message('Edit :name', {values: {name: biolink.name}}))}
              className="block max-w-full truncate rounded-sm text-left font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {biolink.name}
            </button>
          </Item.Title>
        </Item.Row>
        <Item.Row>
          <a
            data-slot="profile-url"
            href={biolink.short_url}
            target="_blank"
            rel="noopener noreferrer"
            className="block min-w-0 max-w-full truncate rounded-sm text-sm text-muted-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {removeProtocol(biolink.short_url)}
          </a>
        </Item.Row>
      </Item.Content>

      <Item.Actions className="shrink-0 gap-1 md:ml-0">
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="min-h-8 shrink-0 gap-1 rounded-full border-border bg-background px-2 text-xs font-medium text-foreground"
          aria-label={trans(message(':count clicks', {values: {count: String(biolink.clicks_count ?? 0)}}))}
          onClick={onInsights}
        >
          <MousePointerClick className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <FormattedNumber value={biolink.clicks_count ?? 0} />
        </Button>

        <Dropdown.Root>
          <Dropdown.Trigger
            render={<Button variant="ghost" size="icon-sm" className="size-10 sm:size-8" />}
            aria-label={trans(message('Storefront actions'))}
          >
            <EllipsisVerticalIcon />
          </Dropdown.Trigger>
          <Dropdown.Content align="end">
            <Dropdown.Item onClick={copyProfileLink}>
              {isCopied ? <CheckIcon /> : <CopyIcon />}
              {copyLabel}
            </Dropdown.Item>
            <Dropdown.Item onClick={onClick}>
              <PencilIcon />
              <Trans message="Edit storefront" />
            </Dropdown.Item>
            <Dropdown.Item
              onClick={() =>
                window.open(biolink.short_url, '_blank', 'noopener,noreferrer')
              }
            >
              <ExternalLinkIcon />
              <Trans message="Open storefront" />
            </Dropdown.Item>
            <Dropdown.Item onClick={onInsights}>
              <BarChart3Icon />
              <Trans message="Insights" />
            </Dropdown.Item>
          </Dropdown.Content>
        </Dropdown.Root>
      </Item.Actions>
    </Item.Root>
  );
}
