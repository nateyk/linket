import {StaticPageTitle} from '@common/seo/static-page-title';
import {useShowGlobalLoadingBar} from '@common/core/use-show-global-loading-bar';
import {showHttpErrorToast} from '@common/http/errors/show-http-error-toast';
import {apiClient} from '@common/http/query-client';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Button} from '@shadcn/button/button';
import {Dialog} from '@shadcn/dialog/dialog';
import {Empty} from '@shadcn/empty/empty';
import {Field} from '@shadcn/forms/field';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {GenericTable} from '@shadcn/table/generic-table';
import {TablePagination} from '@shadcn/table/utils/table-pagination';
import {Input} from '@shadcn/forms/input/input';
import {toast} from '@shadcn/toast/toast';
import {useTable} from '@shadcn/table/utils/use-table';
import {useTableQueryState} from '@shadcn/table/utils/use-table-query-state';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {CheckIcon, PackageSearchIcon, SearchIcon, XIcon} from 'lucide-react';
import {parseAsString} from 'nuqs';
import {useMutation, useQueryClient, useSuspenseQuery} from '@tanstack/react-query';
import {adminDigitalProductColumns} from './admin-digital-products-datatable-columns';
import {AdminDigitalProductsDatatableFilters} from './admin-digital-products-datatable-filters';
import {
  adminDigitalProductsBaseKey,
  adminDigitalProductsOptions,
} from './admin-digital-products-queries';
import {useEffect, useState} from 'react';
import {useMediaQuery} from '@ui/utils/hooks/use-media-query';
import {ItemReviewQueue, reviewQueueKey, reviewQueueState} from './admin-item-review-queue';

export function Component() {
  const {trans} = useTrans();
  const {queryState, setQueryState, deferredSearchParams, isFiltering, isLoading} =
    useTableQueryState({
      filters: AdminDigitalProductsDatatableFilters,
      parsers: {scope: parseAsString.withDefault('')},
    });

  const query = useSuspenseQuery(adminDigitalProductsOptions(deferredSearchParams));
  const items = query.data?.data ?? [];
  const counters = (query.data?.meta?.counters as Record<string, {total: number}>) ?? {};
  const scope = queryState.scope;
  const statusFilter = String((queryState.status as {value?: string} | null)?.value ?? '');
  const queue = reviewQueueKey(scope, statusFilter);
  const isScopeFiltering = queue !== 'all';
  const wide = useMediaQuery('(min-width: 1280px)');
  const medium = useMediaQuery('(min-width: 768px)');

  const selectQueue = (next: string) =>
    setQueryState(reviewQueueState(next), {resetPage: true});

  const clearFilters = () => setQueryState(
    {status: null, query: null, scope: null}, {resetPage: true},
  );

  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [bulkReason, setBulkReason] = useState('');

  useEffect(() => {
    setSelectedIds([]);
  }, [deferredSearchParams]);

  const invalidate = () =>
    queryClient.invalidateQueries({queryKey: adminDigitalProductsBaseKey});

  const bulkApprove = useMutation({
    mutationFn: () =>
      apiClient.post('/api/v1/admin/items/bulk-approve', {
        ids: selectedIds,
      }),
    onSuccess: response => {
      const approvedCount = response.data?.approved ?? 0;
      const skipped = response.data?.skipped ?? 0;
      setSelectedIds([]);
      invalidate();
      toast.success(
        <Trans
          message=":approved approved, :skipped skipped"
          values={{approved: approvedCount, skipped}}
        />,
      );
    },
    onError: error => showHttpErrorToast(error),
  });

  const bulkReject = useMutation({
    mutationFn: () =>
      apiClient.post('/api/v1/admin/items/bulk-reject', {
        ids: selectedIds,
        reason: bulkReason.trim() || null,
      }),
    onSuccess: response => {
      const rejectedCount = response.data?.rejected ?? 0;
      const skipped = response.data?.skipped ?? 0;
      setRejectOpen(false);
      setBulkReason('');
      setSelectedIds([]);
      invalidate();
      toast.success(
        <Trans
          message=":rejected rejected, :skipped skipped"
          values={{rejected: rejectedCount, skipped}}
        />,
      );
    },
    onError: error => showHttpErrorToast(error),
  });

  const table = useTable({
    data: items,
    columns: adminDigitalProductColumns,
    enableMultiRowSelection: true,
    visibleColumns: {creator: !!wide, reviews: !!wide, created_at: !!wide, price_cents: !!medium, status: !!medium},
    selectedRows: selectedIds,
    onSelectedRowsChange: setSelectedIds,
    sort: queryState.sort,
    onSortChange: sort => setQueryState({sort}),
    pagination: {
      per_page: queryState.per_page,
      page: queryState.page,
    },
    onPaginationChange: pagination => setQueryState({...pagination}),
    response: query.data,
  });

  useShowGlobalLoadingBar({isLoading});

  const searchValue = queryState.query ?? '';

  return (
    <DashboardLayout.MainSection>
      <StaticPageTitle>
        <Trans message="Items" />
      </StaticPageTitle>

      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle render={<h1 />}>
          <Trans message="Items" />
        </DashboardLayout.SectionTitle>
      </DashboardLayout.SectionHeader>

      <DashboardLayout.SectionContent className="min-w-0 overflow-y-auto">
        <div className="mx-auto w-full min-w-0 max-w-7xl space-y-3">
          <ItemReviewQueue counters={counters} active={queue} onSelect={selectQueue} />
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <SearchIcon className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                value={searchValue}
                onChange={e => setQueryState({query: e.target.value || null})}
                aria-label={trans({message: 'Search items'})}
                placeholder={trans({message: 'Search by title or creator…'})}
                className="ps-9"
              />
            </div>
            {(isFiltering || isScopeFiltering) && (
              <Button size="sm" variant="ghost" className="shrink-0" onClick={clearFilters}>
                <Trans message="Clear filters" />
              </Button>
            )}
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-card border bg-muted/40 px-3 py-2">
              <span className="text-sm font-medium">
                <Trans
                  message=":count selected"
                  values={{count: selectedIds.length}}
                />
              </span>
              <div className="ms-auto flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedIds([])}
                >
                  <Trans message="Clear" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  color="danger"
                  disabled={bulkReject.isPending}
                  onClick={() => setRejectOpen(true)}
                >
                  <XIcon />
                  <Trans message="Reject" />
                </Button>
                <Button
                  size="sm"
                  disabled={bulkApprove.isPending}
                  onClick={() => bulkApprove.mutate()}
                >
                  <CheckIcon />
                  <Trans message="Approve" />
                </Button>
              </div>
            </div>
          )}

          <div className="min-w-0 overflow-x-auto rounded-card border">
            <div className="min-w-0 [&_thead]:bg-muted/50 [&_th]:h-10 [&_th]:px-2 [&_td]:px-2 [&_td]:py-2 [&_td]:whitespace-normal [&_tbody_tr:hover]:bg-muted/30 [&_tbody_tr]:transition-colors sm:[&_th]:px-3 sm:[&_td]:px-3">
              <GenericTable table={table} />
            </div>
            {!items.length && (
              <DigitalProductsEmptyState
                isFiltering={isFiltering || isScopeFiltering}
                onClearFilters={clearFilters}
              />
            )}
          </div>
          <TablePagination table={table} />
        </div>
      </DashboardLayout.SectionContent>

      <Dialog.Root open={rejectOpen} onOpenChange={setRejectOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop />
          <Dialog.Content className="sm:max-w-lg">
            <Dialog.Header>
              <Dialog.Title>
                <Trans message="Reject products" />
              </Dialog.Title>
              <Dialog.Description>
                <Trans message="Explain what the creators should change. This is sent with each rejection." />
              </Dialog.Description>
            </Dialog.Header>
            <Dialog.Body>
              <Field.Root>
                <Field.Label htmlFor="bulk-rejection-reason">
                  <Trans message="Rejection reason" />
                </Field.Label>
                <Textarea
                  id="bulk-rejection-reason"
                  rows={4}
                  value={bulkReason}
                  onChange={e => setBulkReason(e.target.value)}
                  placeholder={trans({
                    message: 'Explain what the creator should change.',
                  })}
                />
              </Field.Root>
            </Dialog.Body>
            <Dialog.Footer>
              <Dialog.CloseButton>
                <Trans message="Cancel" />
              </Dialog.CloseButton>
              <Button
                variant="outline"
                color="danger"
                disabled={bulkReject.isPending || bulkReason.trim().length < 3}
                onClick={() => bulkReject.mutate()}
              >
                <XIcon />
                <Trans message="Reject" />
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </DashboardLayout.MainSection>
  );
}

function DigitalProductsEmptyState({
  isFiltering,
  onClearFilters,
}: {
  isFiltering: boolean;
  onClearFilters: () => void;
}) {
  return (
    <Empty.Root className="border-0 py-8">
      <Empty.Header>
        <Empty.Media variant="icon">
          <PackageSearchIcon aria-hidden="true" />
        </Empty.Media>
        <Empty.Title>
          {isFiltering ? (
            <Trans message="No matching products" />
          ) : (
            <Trans message="No digital products have been submitted yet" />
          )}
        </Empty.Title>
        <Empty.Description>
          {isFiltering ? (
            <Trans message="Try another search query or different filters." />
          ) : (
            <Trans message="When creators submit products for review, they'll appear here for moderation." />
          )}
        </Empty.Description>
      </Empty.Header>
      {isFiltering && (
        <Empty.Content>
          <Button variant="outline" size="sm" onClick={onClearFilters}>
            <Trans message="Clear filters" />
          </Button>
        </Empty.Content>
      )}
    </Empty.Root>
  );
}
