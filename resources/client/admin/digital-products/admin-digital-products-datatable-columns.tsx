import {apiClient} from '@common/http/query-client';
import {showHttpErrorToast} from '@common/http/errors/show-http-error-toast';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Checkbox} from '@shadcn/forms/checkbox/checkbox';
import {Dialog} from '@shadcn/dialog/dialog';
import {Dropdown} from '@shadcn/dropdown/dropdown';
import {Field} from '@shadcn/forms/field';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {SortableHeader} from '@shadcn/table/utils/sortable-header';
import {toast} from '@shadcn/toast/toast';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {ColumnDef} from '@tanstack/react-table';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {formatMoney} from '@ui/i18n/format-money';
import {Trans} from '@ui/i18n/trans';
import {
  CheckIcon,
  EllipsisIcon,
  EyeIcon,
  FileIcon,
  ShieldCheckIcon,
  StarIcon,
  XIcon,
} from 'lucide-react';
import {useState} from 'react';
import {Link} from 'react-router';
import {
  looksLikeHtml,
  ProductStatusBadge,
  ProductTypeLabel,
  type AdminDigitalProduct,
} from './admin-digital-product-display';
import {adminDigitalProductsBaseKey} from './admin-digital-products-queries';

export const adminDigitalProductColumns: ColumnDef<AdminDigitalProduct>[] = [
  {
    id: 'select',
    size: 40,
    header: ({table}) => (
      <div className="flex justify-center">
        <Checkbox
          checked={
            (table.getIsAllPageRowsSelected() ||
              (table.getIsSomePageRowsSelected() && 'indeterminate')) as any
          }
          onCheckedChange={value => table.toggleAllPageRowsSelected(!!value)}
          aria-label="Select all"
        />
      </div>
    ),
    cell: ({row}) => (
      <div className="flex justify-center">
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={value => row.toggleSelected(!!value)}
          aria-label={`Select ${row.original.title}`}
        />
      </div>
    ),
    enableSorting: false,
    enableHiding: false,
  },
  {
    id: 'title',
    accessorKey: 'title',
    enableSorting: true,
    size: 220,
    header: ({column}) => (
      <SortableHeader column={column} className="p-0">
        <Trans message="Product" />
      </SortableHeader>
    ),
    cell: ({row}) => {
      const product = row.original;
      return (
        <div className="flex min-w-0 items-center gap-2">
          <div className="hidden size-9 shrink-0 items-center sm:flex justify-center overflow-hidden rounded-card-sm border bg-muted sm:size-10">
            {product.cover?.url ? (
              <img src={product.cover.url} alt="" className="size-full object-cover" />
            ) : (
              <FileIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <Link
              to={`/admin/items/${product.id}`}
              className="line-clamp-2 text-sm font-medium leading-snug [overflow-wrap:anywhere] hover:underline hover:underline-offset-3"
              title={product.title}
            >
              {product.title}
            </Link>
            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
              <ProductTypeLabel type={product.type} /> · #{product.id}
            </p>
            <p className="text-xs text-muted-foreground [overflow-wrap:anywhere] xl:hidden">
              {product.creator?.name ?? '—'} · <Trans message=":count reviews" values={{count: product.reviews_count ?? 0}} />
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 md:hidden">
              <ProductStatusBadge status={product.status} hasPendingUpdate={product.has_pending_update} />
              <span className="text-xs font-medium tabular-nums">
                {product.price_cents === 0 ? <Trans message="Free" /> : formatMoney(product.price_cents, product.currency)}
              </span>
            </div>
          </div>
        </div>
      );
    },
  },
  {
    id: 'creator',
    size: 145,
    header: () => <span className="text-sm font-medium"><Trans message="Creator" /></span>,
    cell: ({row}) => {
      const creator = row.original.creator;
      return (
        <div className="min-w-0 max-w-36">
          <p className="truncate text-sm font-medium leading-snug" title={creator?.name}>{creator?.name ?? '—'}</p>
          <p className="truncate text-xs text-muted-foreground" title={creator?.email}>
            {creator?.email ?? '—'}
          </p>
        </div>
      );
    },
  },
  {
    id: 'price_cents',
    accessorKey: 'price_cents',
    enableSorting: true,
    size: 90,
    header: ({column}) => (
      <SortableHeader column={column} className="justify-center p-0">
        <Trans message="Price" />
      </SortableHeader>
    ),
    cell: ({row}) => (
      <div className="text-center">
        {row.original.price_cents === 0 ? (
          <Badge variant="secondary" className="font-medium">
            <Trans message="Free" />
          </Badge>
        ) : (
          <span className="text-sm font-medium tabular-nums">
            {formatMoney(row.original.price_cents, row.original.currency)}
          </span>
        )}
      </div>
    ),
  },
  {
    id: 'status',
    accessorKey: 'status',
    enableSorting: true,
    size: 110,
    header: ({column}) => (
      <SortableHeader column={column} className="justify-center p-0">
        <Trans message="Status" />
      </SortableHeader>
    ),
    cell: ({row}) => (
      <div className="flex justify-center">
        <ProductStatusBadge
          status={row.original.status}
          hasPendingUpdate={row.original.has_pending_update}
        />
      </div>
    ),
  },
  {
    id: 'reviews',
    size: 75,
    enableSorting: false,
    header: () => <span className="block text-center font-medium"><Trans message="Reviews" /></span>,
    cell: ({row}) => {
      const total = row.original.reviews_count ?? 0;
      const hidden = row.original.hidden_reviews_count ?? 0;
      return (
        <div className="text-center">
          <span className="font-medium tabular-nums">{total}</span>
          {hidden > 0 && (
            <p className="text-xs text-muted-foreground">
              <Trans message=":count hidden" values={{count: hidden}} />
            </p>
          )}
        </div>
      );
    },
  },
  {
    id: 'created_at',
    accessorKey: 'created_at',
    enableSorting: true,
    size: 115,
    header: ({column}) => (
      <SortableHeader column={column} className="justify-center p-0">
        <Trans message="Created" />
      </SortableHeader>
    ),
    cell: ({row}) => {
      const {created_at, review_requested_at} = row.original;
      return (
        <div className="text-center text-sm">
          {created_at ? <FormattedDate date={created_at} /> : '—'}
          {review_requested_at && (
            <p className="text-xs text-muted-foreground">
              <Trans message="Submitted" /> <FormattedDate date={review_requested_at} />
            </p>
          )}
        </div>
      );
    },
  },
  {
    id: 'actions',
    size: 80,
    header: () => <span className="block text-end font-medium"><Trans message="Actions" /></span>,
    cell: ({row}) => <ProductActionsButton product={row.original} />,
  },
];

export function ProductActionsButton({
  product,
}: {
  product: AdminDigitalProduct;
}) {
  const queryClient = useQueryClient();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [reason, setReason] = useState('');
  const isUpdate = product.status === 'approved' && !!product.has_pending_update;
  const isActionable = product.status === 'pending_approval' || isUpdate;
  const isPublished = product.status === 'approved' && !product.has_pending_update;

  const approve = useMutation({
    mutationFn: () =>
      apiClient.post(`/api/v1/admin/items/${product.id}/approve`),
    onSuccess: () => {
      setDetailsOpen(false);
      queryClient.invalidateQueries({queryKey: adminDigitalProductsBaseKey});
      toast.success(<Trans message="Product approved." />);
    },
    onError: error => showHttpErrorToast(error),
  });

  const reject = useMutation({
    mutationFn: () =>
      apiClient.post(`/api/v1/admin/items/${product.id}/reject`, {
        reason: reason.trim() || null,
      }),
    onSuccess: () => {
      setDetailsOpen(false);
      setReason('');
      queryClient.invalidateQueries({queryKey: adminDigitalProductsBaseKey});
      toast.success(<Trans message="Product rejected." />);
    },
    onError: error => showHttpErrorToast(error),
  });

  const reReview = useMutation({
    mutationFn: () =>
      apiClient.post(`/api/v1/admin/items/${product.id}/re-review`, {
        reason: reason.trim(),
      }),
    onSuccess: () => {
      setDetailsOpen(false);
      setReason('');
      queryClient.invalidateQueries({queryKey: adminDigitalProductsBaseKey});
      toast.success(<Trans message="Product sent back for review." />);
    },
    onError: error => showHttpErrorToast(error),
  });

  return (
    <>
      <div className="flex items-center justify-end gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          className="hidden sm:inline-flex"
          nativeButton={false}
          render={<Link to={`/admin/items/${product.id}`} aria-label={`Details for ${product.title}`} />}
        >
          <EyeIcon className="size-4" aria-hidden="true" />
        </Button>
        <Dropdown.Root>
          <Dropdown.Trigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="h-8 w-8"
                aria-label={`Actions for ${product.title}`}
              />
            }
          >
            <EllipsisIcon className="size-4" />
          </Dropdown.Trigger>
          <Dropdown.Content align="end">
            <Dropdown.Item
              render={
                <Link to={`/admin/items/${product.id}`} />
              }
            >
              <EyeIcon className="size-4" />
              <Trans message="Details" />
            </Dropdown.Item>
            <Dropdown.Item onClick={() => setDetailsOpen(true)}>
              <ShieldCheckIcon className="size-4" />
              <Trans message="Quick review" />
            </Dropdown.Item>
            <Dropdown.Item
              render={
                <Link to={`/admin/items/${product.id}/reviews`} />
              }
            >
              <StarIcon className="size-4" />
              <Trans message="Reviews" />
            </Dropdown.Item>
          </Dropdown.Content>
        </Dropdown.Root>
      </div>
      <Dialog.Root open={detailsOpen} onOpenChange={setDetailsOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop />
          <Dialog.Content className="sm:max-w-lg">
            <Dialog.Header>
              <Dialog.Title>
                <ShieldCheckIcon className="size-5" aria-hidden="true" />
                <Trans message="Review digital product" />
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                <Trans message="Review and moderate this product" />
              </Dialog.Description>
            </Dialog.Header>
            <Dialog.Body className="space-y-4">
              <div>
                <h3 className="font-medium">{product.title}</h3>
                {product.description &&
                looksLikeHtml(product.description) ? (
                  <div
                    className="prose prose-sm mt-2 max-h-64 max-w-none overflow-y-auto text-muted-foreground [overflow-wrap:anywhere] dark:prose-invert"
                    dangerouslySetInnerHTML={{__html: product.description}}
                  />
                ) : (
                  <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                    {product.description}
                  </p>
                )}
              </div>
              <div className="rounded-md bg-muted p-3 text-sm">
                <p>
                  <Trans
                    message="Creator: :name"
                    values={{name: product.creator?.name ?? '—'}}
                  />
                </p>
                <p>
                  <Trans
                    message="Files: :count"
                    values={{count: product.files?.length ?? 0}}
                  />
                </p>
                <p>
                  <Trans
                    message="Price: :price"
                    values={{
                      price:
                        product.price_cents === 0
                          ? 'Free'
                          : formatMoney(product.price_cents, product.currency),
                    }}
                  />
                </p>
              </div>
              {isUpdate && (
                <p className="rounded-card-sm border bg-muted/50 p-3 text-sm [overflow-wrap:anywhere]">
                  {product.update_reverts_on_rejection ? (
                    <Trans message="Rejecting this update restores the previous approved version." />
                  ) : (
                    <Trans message="No previous approved snapshot is available. Rejecting this update removes the product from publication." />
                  )}
                </p>
              )}
              {product.status === 'rejected' && product.rejection_reason && (
                <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                  <Trans
                    message="Previously rejected: :reason"
                    values={{reason: product.rejection_reason}}
                  />
                </p>
              )}
              {(isActionable || isPublished) && (
                <Field.Root>
                  <Field.Label htmlFor="rejection-reason">
                    <Trans message="Reason" />
                  </Field.Label>
                  <Textarea
                    id="rejection-reason"
                    rows={3}
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                    placeholder="Explain what the creator should change."
                  />
                </Field.Root>
              )}
            </Dialog.Body>
            <Dialog.Footer>
              <Button
                variant="outline"
                onClick={() => setDetailsOpen(false)}
                disabled={approve.isPending || reject.isPending}
              >
                <Trans message="Close" />
              </Button>
              {isPublished && (
                <Button
                  variant="outline"
                  disabled={reReview.isPending || reason.trim().length < 3}
                  onClick={() => reReview.mutate()}
                >
                  <Trans message="Send back for review" />
                </Button>
              )}
              {isActionable && (
                <>
                  <Button
                    variant="outline"
                    color="danger"
                    disabled={reject.isPending || reason.trim().length < 3}
                    onClick={() => reject.mutate()}
                  >
                    <XIcon className="size-4" />
                    <Trans message="Reject" />
                  </Button>
                  <Button
                    disabled={approve.isPending}
                    onClick={() => approve.mutate()}
                  >
                    <CheckIcon className="size-4" />
                    <Trans message="Approve" />
                  </Button>
                </>
              )}
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
