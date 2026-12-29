import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {
  DownloadIcon,
  FileArchiveIcon,
  FileTextIcon,
  HeadphonesIcon,
} from 'lucide-react';
import {Link} from 'react-router';
import {purchasePageHref} from './account-purchases-paths';
import type {PackDetailDownload, PackDetailOrder} from './portal-pack-order';

function fileIcon(name: string | null) {
  const lower = (name ?? '').toLowerCase();
  if (/\.(zip|rar|7z)$/.test(lower)) return FileArchiveIcon;
  if (/\.(mp3|wav|flac|aac|m4a)$/.test(lower)) return HeadphonesIcon;
  return FileTextIcon;
}

export function PortalDownloadFilesCard({
  order,
  files,
  busy,
  onDownload,
  onDownloadAll,
}: {
  order: PackDetailOrder;
  files: PackDetailDownload[];
  busy?: string;
  onDownload: (download: PackDetailDownload) => void;
  onDownloadAll: () => void;
}) {
  const {trans} = useTrans();
  return (
    <section aria-labelledby="files-heading" className="min-w-0">
      <Card.Root size="sm" className="gap-0 py-0">
        <Card.Header className="flex flex-wrap items-center justify-between gap-3 border-b py-4">
          <div className="min-w-0">
            <h2 id="files-heading" className="text-base font-medium">
              <Trans message="Your files" />
            </h2>
            <Card.Description>
              <Trans
                message="[one :count file|other :count files]"
                values={{count: files.length}}
              />
            </Card.Description>
          </div>
          {files.length > 1 && (
            <Button
              size="sm"
              disabled={!!order.is_demo || busy === 'download-all'}
              onClick={onDownloadAll}
            >
              {busy === 'download-all' ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <DownloadIcon data-icon="inline-start" />
              )}
              <Trans message="Download all" />
            </Button>
          )}
        </Card.Header>
        {files.length ? (
          <ul
            className="divide-y divide-border"
            aria-label={trans({message: 'Your files'})}
          >
            {files.map(download => {
              const Icon = fileIcon(download.name);
              const name = download.name ?? trans({message: 'Download file'});
              return (
                <li
                  key={download.id}
                  className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-24 flex-1 sm:min-w-0">
                    <p className="text-sm leading-snug font-medium break-words">
                      {name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      <Trans
                        message=":count left"
                        values={{count: download.remaining_downloads}}
                      />
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="ms-auto shrink-0"
                    disabled={
                      !!order.is_demo || busy === `download-${download.id}`
                    }
                    aria-label={trans({
                      message: 'Download :file',
                      values: {file: name},
                    })}
                    onClick={() => onDownload(download)}
                  >
                    {busy === `download-${download.id}` ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <DownloadIcon data-icon="inline-start" />
                    )}
                    <Trans message="Download" />
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-4 py-5 text-sm text-muted-foreground">
            <Trans message="No downloadable files are available for this purchase right now." />{' '}
            <Link
              className="underline"
              to={purchasePageHref('/myportal?section=orders')}
            >
              <Trans message="View order history" />
            </Link>
          </p>
        )}
      </Card.Root>
    </section>
  );
}
