import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Spinner} from '@shadcn/spinner/spinner';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import useClipboard from '@ui/utils/hooks/use-clipboard';
import {CheckIcon, CopyIcon, MailIcon} from 'lucide-react';
import type {PackDetailOrder} from './portal-pack-order';

export function PortalDownloadAccessCard({
  order,
  remaining,
  busy,
  onResend,
}: {
  order: PackDetailOrder;
  remaining: number;
  busy?: boolean;
  onResend: () => void;
}) {
  const {trans} = useTrans();
  const [copied, copyReference] = useClipboard(order.id);
  return (
    <aside aria-labelledby="access-heading" className="min-w-0">
      <Card.Root size="sm" className="gap-0 py-0">
        <Card.Header className="border-b py-4">
          <h2 id="access-heading" className="text-base font-medium">
            <Trans message="Access" />
          </h2>
        </Card.Header>
        <Card.Content className="py-4">
          <dl className="flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">
                <Trans message="Downloads left" />
              </dt>
              <dd className="font-medium tabular-nums">{remaining}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">
                <Trans message="Purchased" />
              </dt>
              <dd className="text-end">
                {order.paid_at ? <FormattedDate date={order.paid_at} /> : '—'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">
                <Trans message="Order reference" />
              </dt>
              <dd className="min-w-0">
                <Button
                  size="sm"
                  variant="ghost"
                  className="-me-2 h-auto min-h-8 gap-1.5 px-2 font-mono text-xs tabular-nums"
                  aria-label={trans({message: 'Copy order reference'})}
                  title={order.id}
                  onClick={copyReference}
                >
                  #{order.id.slice(-8)}
                  {copied ? (
                    <CheckIcon data-icon="inline-end" />
                  ) : (
                    <CopyIcon data-icon="inline-end" />
                  )}
                </Button>
                <span role="status" className="sr-only">
                  {copied && <Trans message="Copied to clipboard" />}
                </span>
              </dd>
            </div>
          </dl>
        </Card.Content>
        <Card.Footer className="border-t py-3">
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            disabled={!!order.is_demo || busy}
            onClick={onResend}
          >
            {busy ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <MailIcon data-icon="inline-start" />
            )}
            <Trans message="Resend receipt" />
          </Button>
        </Card.Footer>
      </Card.Root>
    </aside>
  );
}
