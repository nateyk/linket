import {useShowGlobalLoadingBar} from '@common/core/use-show-global-loading-bar';
import {showHttpErrorToast} from '@common/http/errors/show-http-error-toast';
import {apiClient} from '@common/http/query-client';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Dialog} from '@shadcn/dialog/dialog';
import {Field} from '@shadcn/forms/field';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {Tabs} from '@shadcn/tabs/tabs';
import {toast} from '@shadcn/toast/toast';
import {useMutation, useQueryClient, useSuspenseQuery} from '@tanstack/react-query';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {formatMoney} from '@ui/i18n/format-money';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {prettyBytes} from '@ui/utils/files/pretty-bytes';
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  FileIcon,
  XIcon,
} from 'lucide-react';
import {useState, type ReactNode} from 'react';
import {Link, useParams} from 'react-router';
import {
  type AdminDigitalProductStatus,
  looksLikeHtml,
  ProductStatusBadge,
  ProductTypeLabel,
} from './admin-digital-product-display';
import {
  adminDigitalProductDetailBaseKey,
  adminDigitalProductDetailOptions,
} from './admin-digital-product-detail-queries';
import {adminDigitalProductsBaseKey} from './admin-digital-products-queries';
import {StatisticsPanel} from '@app/digital-products/shared/product-statistics/statistics-panel';
import {AdminProductReviewsTable} from './admin-product-reviews-table';

type HistoryEvent = {
  id: number;
  event: string;
  actor_role: string;
  actor: {id: number; name: string} | null;
  from_status: string | null;
  to_status: string | null;
  reason: string | null;
  meta: {changed?: string[]; restored?: string[]; review_requested?: boolean} | null;
  created_at: string | null;
};

type AdminProductDetail = {
  id: number;
  title: string;
  description?: string | null;
  learning_outcomes?: string[] | null;
  type?: string;
  is_course?: boolean;
  telegram_access?: {duration_days: number; chat_type: string; connected: boolean; listing_enabled: boolean} | null;
  status: AdminDigitalProductStatus;
  rejection_reason?: string | null;
  review_requested_at?: string | null;
  has_pending_update?: boolean;
  update_reverts_on_rejection?: boolean;
  pending_changes?: Array<{
    field: string;
    label: string;
    before: string;
    after: string;
  }> | null;
  approved_at?: string | null;
  price_cents: number;
  currency: string;
  sales_count: number;
  reviews_count: number;
  created_at?: string | null;
  updated_at?: string | null;
  creator?: {id: number; name: string; email: string; username?: string};
  cover?: {id: number; name: string; url: string} | null;
  files?: Array<{
    id: number;
    name: string;
    file_size: number;
    extension: string;
    download_path: string;
  }>;
  stores?: Array<{id: number; name: string; short_url: string}>;
  course?: {
    id: number;
    published_at?: string | null;
    chapters_count: number;
    lessons_count: number;
    published_lessons_count: number;
  } | null;
  history?: HistoryEvent[];
};

export function Component() {
  const {productId} = useParams();
  const {trans} = useTrans();
  const query = useSuspenseQuery(adminDigitalProductDetailOptions(productId ?? ''));
  const queryClient = useQueryClient();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reReviewOpen, setReReviewOpen] = useState(false);
  const [reason, setReason] = useState('');

  const product = query.data?.data as AdminProductDetail | undefined;

  useShowGlobalLoadingBar({isLoading: query.isFetching});

  const invalidate = () => {
    queryClient.invalidateQueries({queryKey: adminDigitalProductsBaseKey});
    queryClient.invalidateQueries({queryKey: adminDigitalProductDetailBaseKey});
  };

  const approve = useMutation({
    mutationFn: () =>
      apiClient.post(`/api/v1/admin/items/${product?.id}/approve`),
    onSuccess: () => {
      invalidate();
      toast.success(<Trans message="Product approved." />);
    },
    onError: error => showHttpErrorToast(error),
  });

  const reject = useMutation({
    mutationFn: () =>
      apiClient.post(`/api/v1/admin/items/${product?.id}/reject`, {
        reason: reason.trim() || null,
      }),
    onSuccess: () => {
      setRejectOpen(false);
      setReason('');
      invalidate();
      toast.success(<Trans message="Product rejected." />);
    },
    onError: error => showHttpErrorToast(error),
  });

  const reReview = useMutation({
    mutationFn: () =>
      apiClient.post(`/api/v1/admin/items/${product?.id}/re-review`, {
        reason: reason.trim(),
      }),
    onSuccess: () => {
      setReReviewOpen(false);
      setReason('');
      invalidate();
      toast.success(<Trans message="Product sent back for review." />);
    },
    onError: error => showHttpErrorToast(error),
  });

  if (!product) {
    return null;
  }

  const isActionable =
    product.status === 'pending_approval' || !!product.has_pending_update;
  const isPublished = product.status === 'approved' && !product.has_pending_update;
  const primaryStore = product.stores?.[0];
  const isListed = product.status === 'approved' && (product.type === 'telegram_access' ? !!product.telegram_access?.connected && !!product.telegram_access?.listing_enabled : product.is_course
    ? !!product.course?.published_at
    : !!product.files?.length);
  const publicUrl = primaryStore && isListed
    ? `${primaryStore.short_url.replace(/\/$/, '')}/products/${product.id}`
    : null;

  return (
    <DashboardLayout.MainSection>
      <StaticPageTitle>{product.title}</StaticPageTitle>

      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <Button
          variant="ghost"
          size="icon-sm"
          nativeButton={false}
          render={<Link to="/admin/items" aria-label={trans({message: 'Back to products'})} />}
        >
          <ArrowLeftIcon aria-hidden="true" />
        </Button>
        <DashboardLayout.SectionTitle render={<h1 />} className="min-w-0">
          <span className="truncate" title={product.title}>{product.title}</span>
        </DashboardLayout.SectionTitle>
      </DashboardLayout.SectionHeader>

      <DashboardLayout.SectionContent className="min-w-0 overflow-y-auto">
        <div className="mx-auto grid w-full min-w-0 max-w-7xl gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(240px,300px)]">
          <aside className="min-w-0 self-start lg:order-last lg:sticky lg:top-0" aria-label={trans({message: 'Product info'})}>
            <ReviewRail
              product={product}
              publicUrl={publicUrl}
              actions={
                <>
                  {isPublished && (
                    <Button variant="outline" className="w-full" disabled={reReview.isPending} onClick={() => { setReason(''); setReReviewOpen(true); }}>
                      <Trans message="Send back for review" />
                    </Button>
                  )}
                  {isActionable && (
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="outline"
                        color="danger"
                        disabled={reject.isPending || approve.isPending}
                        onClick={() => { setReason(''); setRejectOpen(true); }}
                      >
                        <XIcon aria-hidden="true" />
                        <Trans message="Reject" />
                      </Button>
                      <Button disabled={approve.isPending || reject.isPending} onClick={() => approve.mutate()}>
                        <CheckIcon aria-hidden="true" />
                        <Trans message="Approve" />
                      </Button>
                    </div>
                  )}
                </>
              }
            />
          </aside>
          <Tabs.Root defaultValue="details" className="min-w-0">
            <div className="min-w-0 overflow-x-auto border-b">
              <Tabs.List variant="line" className="w-max justify-start">
                <Tabs.Tab value="details">
                  <Trans message="Details" />
                </Tabs.Tab>
                <Tabs.Tab value="history">
                  <Trans message="History" />
                </Tabs.Tab>
                <Tabs.Tab value="statistics">
                  <Trans message="Statistics" />
                </Tabs.Tab>
                <Tabs.Tab value="reviews">
                  <Trans message="Reviews" />
                </Tabs.Tab>
              </Tabs.List>
            </div>
            <Tabs.Panel value="details" className="min-w-0">
              <DetailsPanel product={product} />
            </Tabs.Panel>
            <Tabs.Panel value="history">
              <HistoryPanel history={product.history ?? []} />
            </Tabs.Panel>
            <Tabs.Panel value="statistics">
              <StatisticsPanel
                productId={String(product.id)}
                queryKey={['adminProductStatistics']}
                endpoint={`/api/v1/admin/items/${product.id}/statistics`}
                currency={product.currency}
              />
            </Tabs.Panel>
            <Tabs.Panel value="reviews">
              <AdminProductReviewsTable productId={String(product.id)} />
            </Tabs.Panel>
          </Tabs.Root>
        </div>
      </DashboardLayout.SectionContent>

      <Dialog.Root open={rejectOpen} onOpenChange={setRejectOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop />
          <Dialog.Content className="sm:max-w-lg">
            <Dialog.Header>
              <Dialog.Title>
                <Trans message="Reject product" />
              </Dialog.Title>
              <Dialog.Description>
                {product.has_pending_update ? (
                  product.update_reverts_on_rejection ? (
                    <Trans message="Rejecting this update restores the previous approved version. Your reason will be sent to the creator." />
                  ) : (
                    <Trans message="No previous approved snapshot is available. Rejecting this update removes the product from publication." />
                  )
                ) : (
                  <Trans message="Explain what the creator should change. This is sent with the rejection." />
                )}
              </Dialog.Description>
            </Dialog.Header>
            <Dialog.Body>
              <Field.Root>
                <Field.Label htmlFor="detail-rejection-reason">
                  <Trans message="Rejection reason" />
                </Field.Label>
                <Textarea
                  id="detail-rejection-reason"
                  rows={4}
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  placeholder={trans({
                    message: 'Explain what the creator should change.',
                  })}
                />
              </Field.Root>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" onClick={() => setRejectOpen(false)}>
                <Trans message="Cancel" />
              </Button>
              <Button
                variant="outline"
                color="danger"
                disabled={reject.isPending || reason.trim().length < 3}
                onClick={() => reject.mutate()}
              >
                <XIcon />
                <Trans message="Reject" />
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={reReviewOpen} onOpenChange={setReReviewOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop />
          <Dialog.Content className="sm:max-w-lg">
            <Dialog.Header>
              <Dialog.Title>
                <Trans message="Send back for review" />
              </Dialog.Title>
              <Dialog.Description>
                <Trans message="This takes the product off the storefront until you approve it again. Past purchases stay available." />
              </Dialog.Description>
            </Dialog.Header>
            <Dialog.Body>
              <Field.Root>
                <Field.Label htmlFor="re-review-reason">
                  <Trans message="Reason" />
                </Field.Label>
                <Textarea
                  id="re-review-reason"
                  rows={4}
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  placeholder={trans({
                    message: 'Explain what needs another look.',
                  })}
                />
              </Field.Root>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" onClick={() => setReReviewOpen(false)}>
                <Trans message="Cancel" />
              </Button>
              <Button
                disabled={reReview.isPending || reason.trim().length < 3}
                onClick={() => reReview.mutate()}
              >
                <Trans message="Send back for review" />
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </DashboardLayout.MainSection>
  );
}

function DetailsPanel({product}: {product: AdminProductDetail}) {
  return (
    <div className="min-w-0 space-y-3">
      {!!product.pending_changes?.length && (
        <Card.Root size="sm" className="min-w-0">
          <Card.Header>
            <h2 className="font-semibold"><Trans message="Pending changes" /></h2>
          </Card.Header>
          <Card.Content className="divide-y text-sm">
            {product.pending_changes.map(change => (
              <div key={change.field} className="grid min-w-0 grid-cols-2 gap-2 py-2 first:pt-0 last:pb-0">
                <p className="col-span-2 min-w-0 font-medium [overflow-wrap:anywhere]">{change.label}</p>
                <div className="min-w-0 rounded-card-sm bg-muted/50 p-2">
                  <p className="text-xs text-muted-foreground"><Trans message="Before" /></p>
                  <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{change.before}</p>
                </div>
                <div className="min-w-0 rounded-card-sm border bg-card p-2">
                  <p className="text-xs text-muted-foreground"><Trans message="After" /></p>
                  <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{change.after}</p>
                </div>
              </div>
            ))}
          </Card.Content>
        </Card.Root>
      )}

      <Card.Root size="sm" className="min-w-0">
        <Card.Content className="space-y-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-card-sm border bg-muted sm:size-24">
              {product.cover?.url ? (
                <img src={product.cover.url} alt="" className="size-full object-cover" />
              ) : (
                <FileIcon className="size-5 text-muted-foreground" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
              <h2 className="text-base font-semibold [overflow-wrap:anywhere]">{product.title}</h2>
              <p className="text-sm text-muted-foreground"><ProductTypeLabel type={product.type} /> · #{product.id}</p>
              <p className="text-sm font-medium tabular-nums">
                {product.price_cents === 0 ? <Trans message="Free" /> : formatMoney(product.price_cents, product.currency)}
              </p>
            </div>
          </div>
          <details open className="group min-w-0 border-t pt-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              <Trans message="Description" />
              <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            {product.description ? (
              looksLikeHtml(product.description) ? (
                <div
                  className="prose prose-sm mt-2 max-w-none min-w-0 [overflow-wrap:anywhere] [&_img]:h-auto [&_img]:max-w-full [&_pre]:overflow-x-auto [&_table]:block [&_table]:overflow-x-auto dark:prose-invert"
                  dangerouslySetInnerHTML={{__html: product.description}}
                />
              ) : (
                <p className="mt-2 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{product.description}</p>
              )
            ) : (
              <p className="mt-2 text-sm text-muted-foreground"><Trans message="No description provided." /></p>
            )}
          </details>
        </Card.Content>
      </Card.Root>

      {!!product.learning_outcomes?.length && (
        <Card.Root size="sm" className="min-w-0">
          <Card.Header>
            <h2 className="font-semibold"><Trans message="Learning outcomes" /></h2>
          </Card.Header>
          <Card.Content>
            <ul className="list-disc space-y-1 ps-5 text-sm [overflow-wrap:anywhere]">
              {product.learning_outcomes.map((outcome, index) => <li key={index}>{outcome}</li>)}
            </ul>
          </Card.Content>
        </Card.Root>
      )}

      {product.type === 'telegram_access' ? (
        <Card.Root size="sm" className="min-w-0">
          <Card.Header><h2 className="font-semibold"><Trans message="Telegram access" /></h2></Card.Header>
          <Card.Content className="flex flex-col gap-2 text-sm">
            <DetailRow label="Chat type">{product.telegram_access?.chat_type ?? '—'}</DetailRow>
            <DetailRow label="Duration">{product.telegram_access?.duration_days === 0 ? <Trans message="No fixed expiry" /> : product.telegram_access?.duration_days ? <Trans message=":count days" values={{count: product.telegram_access.duration_days}} /> : '—'}</DetailRow>
            <DetailRow label="Connection">{product.telegram_access?.connected ? <Trans message="Verified connection recorded" /> : <Trans message="Unavailable" />}</DetailRow>
            <DetailRow label="Public listing">{product.telegram_access?.listing_enabled ? <Trans message="Enabled" /> : <Trans message="Not enabled" />}</DetailRow>
            <p className="text-xs text-muted-foreground"><Trans message="Bot permissions and private chat ownership are checked again before checkout and membership operations." /></p>
          </Card.Content>
        </Card.Root>
      ) : (<Card.Root size="sm" className="min-w-0">
        <Card.Header>
          <h2 className="font-semibold"><Trans message="Files" /> <span className="font-normal text-muted-foreground">({product.files?.length ?? 0})</span></h2>
        </Card.Header>
        <Card.Content className="divide-y text-sm">
          {product.files?.length ? product.files.map(file => (
            <div key={file.id} className="flex min-w-0 items-center gap-2 py-2 first:pt-0 last:pb-0">
              <FileIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-medium [overflow-wrap:anywhere]">{file.name}</p>
                <p className="text-xs text-muted-foreground">{file.extension?.toUpperCase()} · {prettyBytes(file.file_size)}</p>
              </div>
              <AdminFileDownload path={file.download_path} />
            </div>
          )) : (
            <p className="text-sm text-muted-foreground"><Trans message="No files attached." /></p>
          )}
        </Card.Content>
      </Card.Root>)}

      {product.is_course && product.course && (
        <Card.Root size="sm" className="min-w-0">
          <Card.Header>
            <h2 className="font-semibold"><Trans message="Course" /></h2>
          </Card.Header>
          <Card.Content className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <DetailStat label="Chapters" value={String(product.course.chapters_count)} />
            <DetailStat label="Lessons" value={String(product.course.lessons_count)} />
            <DetailStat label="Published lessons" value={String(product.course.published_lessons_count)} />
          </Card.Content>
        </Card.Root>
      )}
    </div>
  );
}

function ReviewRail({
  product,
  publicUrl,
  actions,
}: {
  product: AdminProductDetail;
  publicUrl: string | null;
  actions: ReactNode;
}) {
  return (
    <Card.Root size="sm" className="min-w-0">
      <Card.Header>
        <h2 className="font-semibold"><Trans message="Review status" /></h2>
      </Card.Header>
      <Card.Content className="min-w-0 space-y-3 text-sm">
        <ProductStatusBadge status={product.status} hasPendingUpdate={product.has_pending_update} />
        {product.rejection_reason && (
          <div className="rounded-card-sm border border-destructive/30 bg-destructive/5 p-2 [overflow-wrap:anywhere]">
            <p className="font-medium text-destructive">
              {product.status === 'rejected' ? <Trans message="Rejection reason" /> : <Trans message="Review reason" />}
            </p>
            <p className="mt-1 whitespace-pre-wrap">{product.rejection_reason}</p>
          </div>
        )}
        {actions}
        {publicUrl && (
          <Button variant="outline" size="sm" className="w-full" nativeButton={false} render={<a href={publicUrl} target="_blank" rel="noreferrer" />}>
            <ArrowUpRightIcon aria-hidden="true" />
            <Trans message="View live" />
          </Button>
        )}
        <dl className="space-y-2 border-t pt-3">
          <DetailRow label="ID">#{product.id}</DetailRow>
          <DetailRow label="Type"><ProductTypeLabel type={product.type} /></DetailRow>
          <DetailRow label="Creator">
            {product.creator ? (
              <>
                {product.creator.name}
                <span className="block text-xs text-muted-foreground">{product.creator.email}</span>
              </>
            ) : '—'}
          </DetailRow>
          <DetailRow label="Created">{product.created_at ? <FormattedDate date={product.created_at} /> : '—'}</DetailRow>
          {product.review_requested_at && (
            <DetailRow label="Submitted"><FormattedDate date={product.review_requested_at} /></DetailRow>
          )}
          <DetailRow label="Approved">{product.approved_at ? <FormattedDate date={product.approved_at} /> : '—'}</DetailRow>
          <DetailRow label="Stores">
            {product.stores?.length ? (
              <span className="flex flex-col gap-1">
                {product.stores.map(store => (
                  <a key={store.id} href={store.short_url} target="_blank" rel="noreferrer" className="hover:underline [overflow-wrap:anywhere]">
                    {store.name}
                  </a>
                ))}
              </span>
            ) : '—'}
          </DetailRow>
          <DetailRow label="Sales">{product.sales_count}</DetailRow>
          <DetailRow label="Reviews">{product.reviews_count}</DetailRow>
        </dl>
      </Card.Content>
    </Card.Root>
  );
}

function HistoryPanel({history}: {history: HistoryEvent[]}) {
  if (!history.length) {
    return (
      <Card.Root>
        <Card.Content className="py-10 text-center text-sm text-muted-foreground">
          <Trans message="No history recorded for this product yet." />
        </Card.Content>
      </Card.Root>
    );
  }

  return (
    <Card.Root>
      <Card.Content className="divide-y p-0">
        {history.map(event => (
          <div key={event.id} className="flex gap-3 p-4 text-sm">
            <div className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">
                  {eventLabel(event.event)}
                </span>
                {event.from_status && event.to_status && (
                  <span className="text-xs text-muted-foreground">
                    {event.from_status} → {event.to_status}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {event.actor?.name ?? event.actor_role} ({event.actor_role})
                {' · '}
                <FormattedDate date={event.created_at} />
              </p>
              {event.reason && (
                <p className="text-xs text-destructive">
                  <Trans
                    message="Reason: :reason"
                    values={{reason: event.reason}}
                  />
                </p>
              )}
              {event.meta?.changed && event.meta.changed.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  <Trans
                    message="Changed: :fields"
                    values={{fields: event.meta.changed.join(', ')}}
                  />
                </p>
              )}
              {!!event.meta?.restored?.length && (
                <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  <Trans message="Restored: :fields" values={{fields: event.meta.restored.join(', ')}} />
                </p>
              )}
              {event.meta?.review_requested && (
                <p className="text-xs text-muted-foreground">
                  <Trans message="Queued for review" />
                </p>
              )}
            </div>
          </div>
        ))}
      </Card.Content>
    </Card.Root>
  );
}

function eventLabel(event: string) {
  switch (event) {
    case 'created':
      return <Trans message="Created" />;
    case 'updated':
      return <Trans message="Updated" />;
    case 'submitted':
      return <Trans message="Submitted for review" />;
    case 'update_submitted':
      return <Trans message="Update submitted for review" />;
    case 'approved':
      return <Trans message="Approved" />;
    case 'update_approved':
      return <Trans message="Update approved" />;
    case 'rejected':
      return <Trans message="Rejected" />;
    case 'update_rejected':
      return <Trans message="Update rejected" />;
    case 'update_reverted':
      return <Trans message="Update rejected; previous version restored" />;
    case 'archived':
      return <Trans message="Archived" />;
    case 'unarchived':
      return <Trans message="Restored to draft" />;
    case 're_review':
      return <Trans message="Sent back for review" />;
    default:
      return event;
  }
}

function DetailRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-2">
      <dt className="text-muted-foreground [overflow-wrap:anywhere]"><Trans message={label} /></dt>
      <dd className="min-w-0 text-end [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function DetailStat({label, value}: {label: string; value: string}) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">
        <Trans message={label} />
      </p>
      <p className="text-base font-semibold tabular-nums">{value}</p>
    </div>
  );
}


function AdminFileDownload({path}: {path: string}) {
  const download = useMutation({
    mutationFn: async () => {
      const {data} = await apiClient.get<{url: string}>(path, {params: {prepare: 1}});
      const expectedPath = path.replace(/^\/api\/v1/, '') + '/download';
      if (data.url !== expectedPath) throw new Error('Invalid download route');
      // Native navigation keeps even large files out of the JavaScript heap.
      // The web route still verifies the session and item attachment.
      const link = document.createElement('a');
      link.href = data.url;
      link.download = '';
      link.click();
    },
    onError: error => showHttpErrorToast(
      error,
      <Trans message="Could not download the file. Please try again." />,
    ),
  });
  return (
    <Button
      size="sm"
      variant="outline"
      className="shrink-0"
      disabled={download.isPending}
      onClick={() => download.mutate()}
    >
      <Trans message={download.isPending ? 'Preparing…' : 'Download'} />
    </Button>
  );
}
