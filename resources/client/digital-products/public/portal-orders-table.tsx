import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Empty} from '@shadcn/empty/empty';
import {Dropdown} from '@shadcn/dropdown/dropdown';
import {Spinner} from '@shadcn/spinner/spinner';
import {formatMoney as formatPrice} from '@ui/i18n/format-money';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import useClipboard from '@ui/utils/hooks/use-clipboard';
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  EllipsisIcon,
  FlagIcon,
  MailIcon,
  ReceiptIcon,
  StarIcon,
} from 'lucide-react';
import {lazy, Suspense, useState} from 'react';
const TelegramPurchaseAccessDialog = lazy(() => import('./telegram-purchase-access-dialog').then(module => ({default: module.TelegramPurchaseAccessDialog})));
import {PortalOrderCourseLink} from './my-portal-library-ui';
import {PortalPaymentDisputeDialog} from './portal-payment-dispute-dialog';

export type PortalOrdersTableOrder = {
  id: string;
  product_title: string | null;
  status?: string;
  product_type?: string | null;
  course_id?: number | null;
  currency: string;
  gross_amount_cents: number;
  paid_at: string | null;
  receipt_url?: string | null;
  review: {
    stars: number | null;
    title: string | null;
    review: string | null;
  } | null;
  is_demo?: boolean;
};

function OrderStatus({status}: {status?: string}) {
  switch (status) {
    case 'pending': return <Trans message="Pending" />;
    case 'verifying': return <Trans message="Verifying" />;
    case 'failed': return <Trans message="Failed" />;
    case 'cancelled': return <Trans message="Cancelled" />;
    case 'refunded': return <Trans message="Refunded" />;
    case 'manual_review': return <Trans message="Under review" />;
    case 'completed':
    case undefined: return <Trans message="Paid" />;
    default: return <Trans message="Unavailable" />;
  }
}

function ProductTypeLabel({type}: {type?: string | null}) {
  if (type === 'telegram_access') return <Trans message="Telegram access" />;
  if (type === 'course') {
    return <Trans message="Course" />;
  }
  if (type === 'audio') {
    return <Trans message="Audio" />;
  }
  if (type === 'download') {
    return <Trans message="Files" />;
  }
  return <Trans message="Purchase" />;
}

export function PortalOrdersTable({
  orders,
  busy,
  onResend,
  onReview,
  allowTelegramAccess = false,
}: {
  orders: PortalOrdersTableOrder[];
  busy?: string;
  onResend: (order: PortalOrdersTableOrder) => Promise<void>;
  onReview?: (order: PortalOrdersTableOrder) => void;
  allowTelegramAccess?: boolean;
}) {
  const [disputeOrder, setDisputeOrder] = useState<PortalOrdersTableOrder>();
  const [telegramOrder, setTelegramOrder] = useState<PortalOrdersTableOrder>();

  const titles = new Set<string>();
  const repeated = new Set<string>();
  for (const {product_title: title} of orders) {
    if (!title) continue;
    if (titles.has(title)) repeated.add(title);
    titles.add(title);
  }

  if (!orders.length) {
    return (
      <Empty.Root className="border border-border px-4 py-8">
        <Empty.Header>
          <Empty.Media variant="icon"><ReceiptIcon /></Empty.Media>
          <Empty.Title><Trans message="No orders yet" /></Empty.Title>
          <Empty.Description><Trans message="Orders from your purchases will show up here." /></Empty.Description>
        </Empty.Header>
      </Empty.Root>
    );
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-card border border-border bg-card">
      <table className="w-full table-fixed text-sm">
        <caption className="sr-only">
          <Trans message="Order history" />
        </caption>
        <thead className="border-b border-border bg-muted/50 text-start text-xs text-muted-foreground">
          <tr>
            <th
              scope="col"
              className="px-3 py-2.5 text-start font-medium sm:px-4"
            >
              <Trans message="Product" />
            </th>
            <th
              scope="col"
              className="hidden w-28 px-3 py-2.5 text-start font-medium md:table-cell"
            >
              <Trans message="Date" />
            </th>
            <th
              scope="col"
              className="hidden w-24 px-3 py-2.5 text-start font-medium md:table-cell"
            >
              <Trans message="Status" />
            </th>
            <th
              scope="col"
              className="w-20 px-2 py-2.5 text-end font-medium md:w-32"
            >
              <Trans message="Amount" />
            </th>
            <th scope="col" className="w-12 sm:w-14">
              <span className="sr-only">
                <Trans message="Actions" />
              </span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {orders.map(order => (
            <tr key={order.id} className="align-top">
              <th
                scope="row"
                className="px-3 py-3 text-start font-normal sm:px-4"
              >
                <p className="leading-snug font-medium break-words">
                  {order.product_title || <Trans message="Purchase" />}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <ProductTypeLabel type={order.product_type} />
                  {order.product_title && repeated.has(order.product_title) && (
                    <span className="font-mono">#{order.id.slice(-8)}</span>
                  )}
                  {order.paid_at ? (
                    <span className="md:hidden">
                      <FormattedDate date={order.paid_at} />
                    </span>
                  ) : null}
                  <span className="md:hidden">
                    <OrderStatus status={order.status} />
                  </span>
                </div>
                <PortalOrderCourseLink order={order} />
                {allowTelegramAccess && order.product_type === 'telegram_access' && !order.is_demo && (!order.status || order.status === 'completed') && <Button size="sm" variant="outline" className="mt-2 min-h-11" onClick={() => setTelegramOrder(order)}><Trans message="Manage Telegram access" /></Button>}
              </th>
              <td className="hidden px-3 py-3 text-muted-foreground md:table-cell">
                {order.paid_at ? <FormattedDate date={order.paid_at} /> : '—'}
              </td>
              <td className="hidden px-3 py-3 md:table-cell">
                <Badge variant="secondary">
                  <OrderStatus status={order.status} />
                </Badge>
              </td>
              <td className="px-2 py-3 text-end font-medium break-words tabular-nums">
                {formatPrice(order.gross_amount_cents, order.currency)}
              </td>
              <td className="py-1 text-center">
                <OrderActions
                  order={order}
                  distinguish={!!order.product_title && repeated.has(order.product_title)}
                  busy={busy === `receipt-${order.id}`}
                  onResend={() => void onResend(order)}
                  onReview={onReview ? () => onReview(order) : undefined}
                  onReport={() => setDisputeOrder(order)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {telegramOrder && <Suspense fallback={<p role="status" className="p-3 text-sm"><Trans message="Loading Telegram access..." /></p>}><TelegramPurchaseAccessDialog orderId={telegramOrder.id} title={telegramOrder.product_title ?? 'Telegram access'} onClose={() => setTelegramOrder(undefined)} /></Suspense>}
      {disputeOrder ? (
        <PortalPaymentDisputeDialog
          orderId={disputeOrder.id}
          productTitle={disputeOrder.product_title}
          open={!!disputeOrder}
          onOpenChange={open => {
            if (!open) setDisputeOrder(undefined);
          }}
        />
      ) : null}
    </div>
  );
}

function OrderActions({
  distinguish,
  order,
  busy,
  onResend,
  onReview,
  onReport,
}: {
  distinguish: boolean;
  order: PortalOrdersTableOrder;
  busy: boolean;
  onResend: () => void;
  onReview?: () => void;
  onReport: () => void;
}) {
  const {trans} = useTrans();
  const [copied, copyReference] = useClipboard(order.id);

  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        render={<Button variant="ghost" size="icon" className="size-11" />}
        aria-label={trans({
          message: 'Order actions for :product',
          values: {product: distinguish ? `${order.product_title} #${order.id.slice(-8)}` : order.product_title || order.id},
        })}
      >
        {busy ? (
          <Spinner />
        ) : copied ? (
          <CheckIcon aria-hidden />
        ) : (
          <EllipsisIcon aria-hidden />
        )}
      </Dropdown.Trigger>
      <Dropdown.Content align="end">
        {onReview && !order.is_demo && (!order.status || order.status === 'completed') ? (
          <Dropdown.Item onClick={onReview}>
            <StarIcon />
            {order.review ? (
              <Trans message="Edit review" />
            ) : (
              <Trans message="Review" />
            )}
          </Dropdown.Item>
        ) : null}
        {order.receipt_url && !order.is_demo && (
          <Dropdown.LinkItem href={order.receipt_url} download>
            <DownloadIcon />
            <Trans message="Download receipt" />
          </Dropdown.LinkItem>
        )}
        {(!order.status || order.status === 'completed') && <Dropdown.Item disabled={busy} onClick={onResend}>
          <MailIcon />
          <Trans message="Resend receipt" />
        </Dropdown.Item>}
        {!order.is_demo ? (
          <Dropdown.Item onClick={onReport}>
            <FlagIcon />
            <Trans message="Report" />
          </Dropdown.Item>
        ) : null}
        <Dropdown.Separator />
        <Dropdown.Item className="whitespace-nowrap" onClick={copyReference}>
          <CopyIcon />
          <Trans message="Copy reference" />
        </Dropdown.Item>
      </Dropdown.Content>
    </Dropdown.Root>
  );
}
