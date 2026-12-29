import {
  isAccountPurchaseSurface,
  purchaseApiBase,
  purchasePageHref,
} from './account-purchases-paths';
import {Alert} from '@shadcn/alert/alert';
import {Button} from '@shadcn/button/button';
import {Spinner} from '@shadcn/spinner/spinner';
import {apiClient} from '@common/http/query-client';
import {Trans} from '@ui/i18n/trans';
import {ArrowLeftIcon, PackageOpenIcon} from 'lucide-react';
import {useEffect, useState} from 'react';
import {Link, useParams} from 'react-router';
import {MyPortalShell} from './my-portal-shell';
import {PortalDownloadAccessCard} from './portal-download-access-card';
import {PortalDownloadFilesCard} from './portal-download-files-card';
import {downloadPackFile, resendPackReceipt} from './portal-pack-actions';
import {
  demoPackOrder,
  findPackOrder,
  remainingDownloads,
  type PackDetailDownload,
  type PackDetailOrder,
} from './portal-pack-order';

export function Component() {
  const account = isAccountPurchaseSurface();
  const {orderId} = useParams<{orderId: string}>();
  const [order, setOrder] = useState<PackDetailOrder | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<string>();

  useEffect(() => {
    if (!orderId) {
      setError('Purchase not found.');
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    setOrder(null);

    apiClient
      .get(purchaseApiBase(account) + '/library', {signal: controller.signal})
      .then(response => {
        const payload = response.data;
        const orders = (payload?.orders ??
          payload?.data?.orders ??
          []) as PackDetailOrder[];
        const found =
          findPackOrder(orders, orderId, 'download') ??
          (account ? undefined : demoPackOrder(orderId, 'download'));
        if (!found) {
          setError('This download is not available in your library.');
          return;
        }
        setOrder(found);
      })
      .catch(reason => {
        if (controller.signal.aborted) return;
        if (reason instanceof DOMException && reason.name === 'AbortError') {
          return;
        }
        const demo = account ? undefined : demoPackOrder(orderId, 'download');
        if (demo) {
          setOrder(demo);
          return;
        }
        setError('Unable to load this download.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [orderId, attempt, account]);

  const onDownload = async (download: PackDetailDownload) => {
    if (!order) {
      return;
    }
    setBusy(`download-${download.id}`);
    try {
      await downloadPackFile(order, download);
    } finally {
      setBusy(undefined);
    }
  };

  const onDownloadAll = async () => {
    if (!order) {
      return;
    }
    const available = order.downloads.filter(d => d.available);
    setBusy('download-all');
    try {
      for (const download of available) {
        await downloadPackFile(order, download);
      }
    } finally {
      setBusy(undefined);
    }
  };

  const onResend = async () => {
    if (!order) {
      return;
    }
    setBusy(`receipt-${order.id}`);
    try {
      await resendPackReceipt(order);
    } finally {
      setBusy(undefined);
    }
  };

  if (loading) {
    return (
      <MyPortalShell wide>
        <div className="flex min-h-64 items-center justify-center">
          <Spinner />
        </div>
      </MyPortalShell>
    );
  }

  if (error || !order) {
    return (
      <MyPortalShell wide>
        <Alert.Root variant="warning" fillStyle="subtleFill">
          <Alert.Title>
            <Trans message="Download unavailable" />
          </Alert.Title>
          <Alert.Description>
            <Trans message={error ?? 'Purchase not found.'} />
          </Alert.Description>
        </Alert.Root>
        {orderId && (
          <Button
            className="mt-4 w-fit"
            onClick={() => setAttempt(value => value + 1)}
          >
            <Trans message="Try again" />
          </Button>
        )}
        <Button
          variant="outline"
          className="mt-4 w-fit"
          render={<Link to={purchasePageHref('/myportal?section=downloads')} />}
        >
          <Trans message="Back to downloads" />
        </Button>
      </MyPortalShell>
    );
  }

  const files = order.downloads.filter(d => d.available);
  const remaining = remainingDownloads(order);

  return (
    <MyPortalShell wide>
      <div className="flex flex-col gap-5 pt-4 sm:gap-6 sm:pt-0">
        <Link
          to={purchasePageHref('/myportal?section=downloads')}
          className="inline-flex w-fit items-center gap-1.5 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-ring"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          <Trans message="Downloads" />
        </Link>
        <header className="flex min-w-0 items-center gap-4">
          <div className="size-20 shrink-0 overflow-hidden rounded-md border border-border bg-muted sm:h-24 sm:w-32">
            {order.product_cover ? (
              <img
                src={order.product_cover}
                alt=""
                className="size-full object-cover"
              />
            ) : (
              <div className="flex size-full items-center justify-center text-muted-foreground">
                <PackageOpenIcon className="size-7" aria-hidden="true" />
              </div>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm text-muted-foreground">
              <Trans message="Digital download" />
            </p>
            <h1 className="text-xl leading-snug font-semibold tracking-tight break-words sm:text-2xl">
              {order.product_title || <Trans message="Digital product" />}
            </h1>
          </div>
        </header>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
          <PortalDownloadFilesCard
            order={order}
            files={files}
            busy={busy}
            onDownload={download => void onDownload(download)}
            onDownloadAll={() => void onDownloadAll()}
          />
          <PortalDownloadAccessCard
            order={order}
            remaining={remaining}
            busy={busy === `receipt-${order.id}`}
            onResend={() => void onResend()}
          />
        </div>
      </div>
    </MyPortalShell>
  );
}
