import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage} from '@common/http/errors/parsed-api-error';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {AlertDialog} from '@shadcn/alert-dialog/alert-dialog';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Dropdown} from '@shadcn/dropdown/dropdown';
import {Empty} from '@shadcn/empty/empty';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {formatMoney} from '@ui/i18n/format-money';
import {FormattedCurrency} from '@ui/i18n/formatted-currency';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {useTrans} from '@ui/i18n/use-trans';
import {toast} from '@ui/toast/toast';
import useClipboard from '@ui/utils/hooks/use-clipboard';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  BarChart3Icon,
  ChartNoAxesCombinedIcon,
  CircleAlertIcon,
  CopyIcon,
  CopyPlusIcon,
  ExternalLinkIcon,
  GraduationCapIcon,
  MoreHorizontalIcon,
  PackageIcon,
  PackagePlusIcon,
  ShoppingBagIcon,
  PencilIcon,
  SendIcon,
  StarIcon,
  StoreIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {Link} from 'react-router';
import {cn} from '@ui/utils/cn';
import {CreatorListingToolbar} from '@app/dashboard/creator-listing-toolbar';
import {CreateProductDialog} from './create-product-dialog';

export type ProductStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'archived';

export type ItemStatus = ProductStatus | 'published';

export interface StatusBadgeProps {
  status: ItemStatus;
  hasPendingUpdate?: boolean;
  className?: string;
}

type ProductBiolink = {
  id: number;
  name: string;
  short_url: string;
};

type Product = {
  id: number;
  title: string;
  description?: string | null;
  price_cents: number;
  currency: string;
  type?: string;
  is_course?: boolean;
  status: ProductStatus;
  rejection_reason?: string | null;
  review_requested_at?: string | null;
  has_pending_update?: boolean;
  sales_count: number;
  gross_revenue_cents: number;
  cover?: {url: string} | null;
  files?: unknown[];
  biolinks?: ProductBiolink[];
  course?: {id: number} | null;
};

type ProductsResponse = {
  data?: Product[];
  meta?: {
    current_page?: number;
    last_page?: number;
    total?: number;
    per_page?: number;
  };
};

export function Component() {
  const {trans} = useTrans();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [submittingId, setSubmittingId] = useState<number>();
  const [busyId, setBusyId] = useState<number>();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('latest');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++latestRequest.current;
    setLoading(true);
    setError(undefined);

    try {
      const response = await apiClient.get('/api/v1/items', {
        params: {
          page,
          per_page: 12,
          search: search.trim() || undefined,
          status: status || undefined,
          sort: sort || undefined,
        },
      });
      if (requestId !== latestRequest.current) return;

      const payload: ProductsResponse = response.data;
      const nextLastPage = payload.meta?.last_page ?? 1;
      setProducts(payload.data ?? []);
      setLastPage(nextLastPage);
      if (page > nextLastPage) {
        setPage(current => (current === page ? nextLastPage : current));
      }
    } catch (reason) {
      if (requestId === latestRequest.current) {
        setError(
          getApiErrorMessage(reason) ||
            trans({message: 'Unable to load digital products.'}),
        );
      }
    } finally {
      if (requestId === latestRequest.current) {
        setLoading(false);
      }
    }
  }, [page, search, sort, status, trans]);

  const activeLoad = useRef(load);
  useEffect(() => {
    activeLoad.current = load;
    void load();
    return () => {
      latestRequest.current++;
    };
  }, [load]);

  const submit = async (product: Product) => {
    setSubmittingId(product.id);
    setError(undefined);

    try {
      await apiClient.post(`/api/v1/items/${product.id}/submit`);
      toast.positive(message('Product submitted for review'));
      await activeLoad.current();
    } catch (reason) {
      setError(
        getApiErrorMessage(reason) ||
          trans({message: 'Unable to submit product.'}),
      );
    } finally {
      setSubmittingId(undefined);
    }
  };

  const duplicate = async (product: Product) => {
    setBusyId(product.id);
    setError(undefined);
    try {
      await apiClient.post(`/api/v1/items/${product.id}/duplicate`);
      toast.positive(message('Product duplicated as a draft'));
      setPage(1);
      await activeLoad.current();
    } catch (reason) {
      setError(
        getApiErrorMessage(reason) ||
          trans({message: 'Unable to duplicate product.'}),
      );
    } finally {
      setBusyId(undefined);
    }
  };

  const archive = async (product: Product) => {
    setBusyId(product.id);
    setError(undefined);
    try {
      await apiClient.post(`/api/v1/items/${product.id}/archive`);
      toast.positive(message('Product archived'));
      await activeLoad.current();
    } catch (reason) {
      setError(
        getApiErrorMessage(reason) ||
          trans({message: 'Unable to archive product.'}),
      );
    } finally {
      setBusyId(undefined);
    }
  };

  const unarchive = async (product: Product) => {
    setBusyId(product.id);
    setError(undefined);
    try {
      await apiClient.post(`/api/v1/items/${product.id}/unarchive`);
      toast.positive(message('Product restored to draft'));
      await activeLoad.current();
    } catch (reason) {
      setError(
        getApiErrorMessage(reason) ||
          trans({message: 'Unable to restore product.'}),
      );
    } finally {
      setBusyId(undefined);
    }
  };

  const remove = async (product: Product): Promise<boolean> => {
    setBusyId(product.id);
    setError(undefined);

    try {
      await apiClient.delete(`/api/v1/items/${product.id}`);
      toast.positive(message('Product deleted'));
      await activeLoad.current();
      return true;
    } catch (reason) {
      setError(
        getApiErrorMessage(reason) ||
          trans({message: 'Unable to delete product.'}),
      );
      return false;
    } finally {
      setBusyId(undefined);
    }
  };

  return (
    <DashboardLayout.MainSection>
      <StaticPageTitle>
        <Trans message="My Items" />
      </StaticPageTitle>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle render={<h1 />}>
          <Trans message="My Items" />
        </DashboardLayout.SectionTitle>
        <Button
          className="max-sm:h-10 max-sm:px-2.5"
          onClick={() => setCreateDialogOpen(true)}
        >
          <PackagePlusIcon data-icon="inline-start" aria-hidden="true" />
          <Trans message="New product" />
        </Button>
      </DashboardLayout.SectionHeader>

      <DashboardLayout.SectionContent className="overflow-y-auto">
        <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-4 sm:gap-5">
          {error && <ErrorNotice message={error} onRetry={() => void load()} />}

          <CreatorListingToolbar
            search={search}
            searchLabel={trans({message: 'Search products'})}
            onSearchChange={value => {
              setSearch(value);
              setPage(1);
            }}
            status={status}
            onStatusChange={value => {
              setStatus(value);
              setPage(1);
            }}
            statusOptions={[
              {value: 'draft', label: <Trans message="Draft" />},
              {value: 'pending_approval', label: <Trans message="In review" />},
              {value: 'approved', label: <Trans message="Published" />},
              {value: 'rejected', label: <Trans message="Needs changes" />},
              {value: 'archived', label: <Trans message="Archived" />},
            ]}
            sort={sort}
            onSortChange={value => {
              setSort(value);
              setPage(1);
            }}
            sortOptions={[
              {value: 'latest', label: <Trans message="Newest" />},
              {value: 'oldest', label: <Trans message="Oldest" />},
              {value: 'title', label: <Trans message="Title" />},
              {value: '-sales', label: <Trans message="Most sales" />},
              {value: '-revenue', label: <Trans message="Highest revenue" />},
            ]}
            onClear={() => {
              setSearch('');
              setStatus('');
              setSort('latest');
              setPage(1);
            }}
          />

          {loading ? (
            <ProductSkeleton />
          ) : products.length ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 xl:gap-5">
                {products.map(product => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    submitting={submittingId === product.id}
                    busy={busyId === product.id}
                    onSubmit={() => void submit(product)}
                    onDuplicate={() => void duplicate(product)}
                    onArchive={() => void archive(product)}
                    onUnarchive={() => void unarchive(product)}
                    onDelete={() => remove(product)}
                  />
                ))}
              </div>
              {lastPage > 1 && (
                <nav
                  className="flex flex-wrap items-center justify-between gap-2"
                  aria-label={trans({message: 'Product pages'})}
                >
                  <Button
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage(current => Math.max(1, current - 1))}
                  >
                    <Trans message="Previous" />
                  </Button>
                  <p className="text-sm text-muted-foreground">
                    <Trans
                      message="Page :page of :last"
                      values={{page, last: lastPage}}
                    />
                  </p>
                  <Button
                    variant="outline"
                    disabled={page >= lastPage}
                    onClick={() =>
                      setPage(current => Math.min(lastPage, current + 1))
                    }
                  >
                    <Trans message="Next" />
                  </Button>
                </nav>
              )}
            </>
          ) : search.trim() || status ? (
            <div className="flex min-h-52 flex-col items-center justify-center gap-3 rounded-card-sm border border-dashed p-6 text-center" role="status">
              <p className="text-sm font-medium"><Trans message="No matching products" /></p>
            </div>
          ) : (
            <EmptyProducts onNewProduct={() => setCreateDialogOpen(true)} />
          )}
        </div>
      </DashboardLayout.SectionContent>

      <CreateProductDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
      />
    </DashboardLayout.MainSection>
  );
}

function ErrorNotice({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      aria-live="polite"
      className="flex items-center gap-3 rounded-card border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
    >
      <CircleAlertIcon className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">{message}</span>
      <Button size="sm" variant="outline" color="danger" onClick={onRetry}>
        <Trans message="Retry" />
      </Button>
    </div>
  );
}

function ProductCard({
  product,
  submitting,
  busy,
  onSubmit,
  onDuplicate,
  onArchive,
  onUnarchive,
  onDelete,
}: {
  product: Product;
  submitting: boolean;
  busy: boolean;
  onSubmit: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onUnarchive: () => void;
  onDelete: () => Promise<boolean>;
}) {
  const {trans} = useTrans();
  const canSubmit = product.status === 'draft' || product.status === 'rejected';
  const isCourse = product.type === 'course' || product.is_course === true;
  const editPath = isCourse
    ? `/dashboard/items/${product.id}/course`
    : product.type === 'telegram_access' ? `/dashboard/items/${product.id}/telegram` : `/dashboard/items/${product.id}/edit`;
  const showSales =
    product.status === 'approved' ||
    product.sales_count > 0 ||
    product.gross_revenue_cents > 0;

  return (
    <Card.Root className="group flex h-full flex-col gap-0 overflow-hidden py-0 ring-1 ring-foreground/10 transition-shadow hover:shadow-sm">
      <Card.Header className="relative block p-0">
        <Link
          to={editPath}
          aria-label={trans({
            message: 'Edit :title',
            values: {title: product.title},
          })}
          className="block aspect-video overflow-hidden bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          {product.cover?.url ? (
            <img
              className="size-full object-cover"
              src={product.cover.url}
              loading="lazy"
              decoding="async"
              alt=""
            />
          ) : (
            <ProductCoverFallback />
          )}
        </Link>
        <div className="absolute start-3 top-3">
          <StatusBadge
            status={product.status}
            hasPendingUpdate={product.has_pending_update}
          />
        </div>
      </Card.Header>

      <Card.Content className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Card.Title className="text-sm font-semibold leading-5">
              <Link
                to={editPath}
                className="line-clamp-2 [overflow-wrap:anywhere] hover:underline hover:underline-offset-3 focus-visible:outline-2 focus-visible:outline-ring"
              >
                {product.title}
              </Link>
            </Card.Title>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
              <span className="font-medium text-foreground">
                {product.price_cents === 0 ? (
                  <Trans message="Free access" />
                ) : (
                  <FormattedCurrency
                    valueInCents={product.price_cents}
                    currency={product.currency.toUpperCase()}
                  />
                )}
              </span>
              <span aria-hidden="true" className="text-muted-foreground">
                ·
              </span>
              <span className="text-muted-foreground">
                {isCourse ? (
                  <Trans message="Course" />
                ) : product.type === 'telegram_access' ? (
                  <Trans message="Telegram access" />
                ) : product.type === 'ebook' ? (
                  <Trans message="E-book" />
                ) : product.type === 'audio' ? (
                  <Trans message="Audio" />
                ) : (
                  <Trans message="Digital download" />
                )}
              </span>
            </div>
          </div>
          <ProductActions
            product={product}
            editPath={editPath}
            isCourse={isCourse}
            canSubmit={canSubmit}
            submitting={submitting}
            busy={busy}
            onSubmit={onSubmit}
            onDuplicate={onDuplicate}
            onArchive={onArchive}
            onUnarchive={onUnarchive}
            onDelete={onDelete}
          />
        </div>

        {showSales && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <ShoppingBagIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <SalesLabel count={product.sales_count} />
            <span aria-hidden="true">·</span>
            <Trans
              message=":amount earned"
              values={{
                amount: formatMoney(
                  product.gross_revenue_cents,
                  product.currency.toUpperCase(),
                ),
              }}
            />
          </div>
        )}

        {(product.status === 'rejected' ||
          product.status === 'pending_approval') &&
          product.rejection_reason && (
            <div className="flex gap-2 rounded-card-sm bg-destructive/8 p-2.5 text-xs leading-4 text-destructive">
              <TriangleAlertIcon
                className="mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span className="line-clamp-2">{product.rejection_reason}</span>
            </div>
          )}
      </Card.Content>
    </Card.Root>
  );
}

function SalesLabel({count}: {count: number}) {
  return count === 1 ? (
    <Trans message=":count sale" values={{count}} />
  ) : (
    <Trans message=":count sales" values={{count}} />
  );
}

function ProductActions({
  product,
  editPath,
  isCourse,
  canSubmit,
  submitting,
  busy,
  onSubmit,
  onDuplicate,
  onArchive,
  onUnarchive,
  onDelete,
}: {
  product: Product;
  editPath: string;
  isCourse: boolean;
  canSubmit: boolean;
  submitting: boolean;
  busy: boolean;
  onSubmit: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onUnarchive: () => void;
  onDelete: () => Promise<boolean>;
}) {
  const {trans} = useTrans();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const hasSales = product.sales_count > 0;
  const publishedStores =
    product.status === 'approved' && (product.type !== 'telegram_access' || getBootstrapData()?.telegram_access_sales_enabled) ? product.biolinks : undefined;
  const primaryStore = publishedStores?.[0];
  const [, copyToClipboard] = useClipboard(
    primaryStore ? productPublicUrl(product, primaryStore) : '',
  );

  return (
    <>
      <Dropdown.Root>
        <Dropdown.Trigger
          aria-label={trans({message: 'More product actions'})}
          render={
            <Button variant="ghost" size="icon-sm" className="max-sm:size-11" />
          }
        >
          <MoreHorizontalIcon />
        </Dropdown.Trigger>
        <Dropdown.Content
          align="end"
          alignOffset={-4}
          sideOffset={4}
          className="w-52"
        >
          <Dropdown.LinkItem render={<Link to={editPath} />}>
            {isCourse ? <GraduationCapIcon /> : <PencilIcon />}
            {isCourse ? (
              <Trans message="Edit course" />
            ) : (
              <Trans message="Edit product" />
            )}
          </Dropdown.LinkItem>

          {canSubmit && (
            <Dropdown.Item
              disabled={submitting || busy || (!isCourse && product.type !== 'telegram_access' && !product.files?.length)}
              onClick={onSubmit}
            >
              <SendIcon />
              {submitting ? (
                <Trans message="Submitting..." />
              ) : product.status === 'rejected' ? (
                <Trans message="Resubmit for review" />
              ) : (
                <Trans message="Submit for review" />
              )}
            </Dropdown.Item>
          )}

          {product.type !== 'telegram_access' && <Dropdown.Item disabled={busy} onClick={onDuplicate}>
            <CopyPlusIcon />
            <Trans message="Duplicate" />
          </Dropdown.Item>}

          {product.status === 'archived' ? (
            <Dropdown.Item disabled={busy} onClick={onUnarchive}>
              <ArchiveRestoreIcon />
              <Trans message="Restore to draft" />
            </Dropdown.Item>
          ) : (
            <Dropdown.Item disabled={busy} onClick={onArchive}>
              <ArchiveIcon />
              <Trans message="Archive" />
            </Dropdown.Item>
          )}

          <Dropdown.Sub>
            <Dropdown.SubTrigger openOnHover={false}>
              <ChartNoAxesCombinedIcon />
              <Trans message="Reports" />
            </Dropdown.SubTrigger>
            <Dropdown.SubContent className="w-52">
              {isCourse && (
                <Dropdown.LinkItem
                  render={<Link to={`/dashboard/items/${product.id}/course/analytics`} />}
                >
                  <BarChart3Icon />
                  <Trans message="Course analytics" />
                </Dropdown.LinkItem>
              )}
              <Dropdown.LinkItem
                render={<Link to={`/dashboard/items/${product.id}/statistics`} />}
              >
                <ChartNoAxesCombinedIcon />
                <Trans message="Sales statistics" />
              </Dropdown.LinkItem>
              <Dropdown.LinkItem
                render={<Link to={`/dashboard/items/${product.id}/reviews`} />}
              >
                <StarIcon />
                <Trans message="Customer reviews" />
              </Dropdown.LinkItem>
            </Dropdown.SubContent>
          </Dropdown.Sub>

          {primaryStore && (
            <>
              <Dropdown.Item
                onClick={() => {
                  copyToClipboard();
                  toast.positive(message('Product link copied'));
                }}
              >
                <CopyIcon />
                <Trans message="Copy public link" />
              </Dropdown.Item>
              <Dropdown.Separator />
              <Dropdown.Group>
                <Dropdown.GroupLabel>
                  <Trans message="Published on" />
                </Dropdown.GroupLabel>
                {publishedStores?.map(store => (
                  <Dropdown.LinkItem
                    key={store.id}
                    href={productPublicUrl(product, store)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLinkIcon />
                    <span className="min-w-0 truncate">{store.name}</span>
                  </Dropdown.LinkItem>
                ))}
              </Dropdown.Group>
            </>
          )}

          <Dropdown.Separator />
          <Dropdown.Item
            variant="destructive"
            disabled={hasSales}
            onClick={() => setDeleteDialogOpen(true)}
          >
            <Trash2Icon />
            {hasSales ? (
              <Trans message="Delete blocked after sales" />
            ) : (
              <Trans message="Delete product" />
            )}
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Root>

      <AlertDialog.Root
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
      >
        <AlertDialog.Portal>
          <AlertDialog.Backdrop />
          <AlertDialog.Content size="sm">
            <AlertDialog.Header>
              <AlertDialog.Media className="bg-destructive/10 text-destructive">
                <Trash2Icon />
              </AlertDialog.Media>
              <AlertDialog.Title>
                <Trans message="Delete this product?" />
              </AlertDialog.Title>
              <AlertDialog.Description>
                <Trans message="This removes the product from every storefront. Purchased files stay available to buyers through their orders. This action cannot be undone." />
              </AlertDialog.Description>
            </AlertDialog.Header>
            <AlertDialog.Footer>
              <AlertDialog.Cancel disabled={busy}>
                <Trans message="Cancel" />
              </AlertDialog.Cancel>
              <AlertDialog.Action
                color="danger"
                disabled={busy}
                onClick={async () => {
                  if (await onDelete()) {
                    setDeleteDialogOpen(false);
                  }
                }}
              >
                {busy ? (
                  <Trans message="Deleting..." />
                ) : (
                  <Trans message="Delete product" />
                )}
              </AlertDialog.Action>
            </AlertDialog.Footer>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}

function ProductCoverFallback() {
  return (
    <div className="flex size-full items-center justify-center bg-muted text-muted-foreground">
      <PackageIcon className="size-8" aria-hidden="true" />
    </div>
  );
}

const coverBadgeClass =
  'bg-background dark:bg-background shadow-xs ring-1 ring-foreground/10';

export function StatusBadge({
  status,
  hasPendingUpdate = false,
  className,
}: StatusBadgeProps) {
  const isPendingUpdate =
    (status === 'approved' || status === 'published') && hasPendingUpdate;

  if (isPendingUpdate) {
    return (
      <Badge
        variant="warning"
        className={cn(coverBadgeClass, 'text-warning', className)}
      >
        <Trans message="Update under review" />
      </Badge>
    );
  }

  switch (status) {
    case 'pending_approval':
      return (
        <Badge
          variant="warning"
          className={cn(coverBadgeClass, 'text-warning', className)}
        >
          <Trans message="In review" />
        </Badge>
      );
    case 'approved':
    case 'published':
      return (
        <Badge
          variant="positive"
          className={cn(coverBadgeClass, 'text-positive', className)}
        >
          <Trans message="Published" />
        </Badge>
      );
    case 'rejected':
      return (
        <Badge
          variant="destructive"
          className={cn(coverBadgeClass, 'text-destructive', className)}
        >
          <Trans message="Needs changes" />
        </Badge>
      );
    case 'archived':
      return (
        <Badge
          variant="secondary"
          className={cn(coverBadgeClass, 'text-muted-foreground', className)}
        >
          <Trans message="Archived" />
        </Badge>
      );
    case 'draft':
    default:
      return (
        <Badge
          variant="secondary"
          className={cn(coverBadgeClass, 'text-muted-foreground', className)}
        >
          <Trans message="Draft" />
        </Badge>
      );
  }
}

function EmptyProducts({onNewProduct}: {onNewProduct: () => void}) {
  return (
    <Empty.Root className="rounded-card border border-dashed py-10">
      <Empty.Header>
        <Empty.Media variant="icon">
          <StoreIcon />
        </Empty.Media>
        <Empty.Title>
          <Trans message="No products yet" />
        </Empty.Title>
        <Empty.Description>
          <Trans message="Create a course or a downloadable product to get started." />
        </Empty.Description>
      </Empty.Header>
      <Empty.Content>
        <Button onClick={onNewProduct}>
          <PackagePlusIcon />
          <Trans message="Create product" />
        </Button>
      </Empty.Content>
    </Empty.Root>
  );
}

function ProductSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 xl:gap-5">
      {[1, 2, 3].map(item => (
        <Card.Root key={item} className="gap-0 overflow-hidden py-0">
          <Card.Header className="p-0">
            <Skeleton className="aspect-video w-full rounded-none" />
          </Card.Header>
          <Card.Content className="flex items-start justify-between gap-2 p-4">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
            </div>
            <Skeleton className="size-8 max-sm:size-11" />
          </Card.Content>
        </Card.Root>
      ))}
    </div>
  );
}

function productPublicUrl(product: Product, biolink: ProductBiolink): string {
  return `${biolink.short_url.replace(/\/$/, '')}/products/${product.id}`;
}
