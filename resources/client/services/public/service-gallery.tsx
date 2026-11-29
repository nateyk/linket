import {normalizeMediaUrl} from '@common/uploads/normalize-media-url';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import {BriefcaseBusinessIcon} from 'lucide-react';
import {useState} from 'react';

export function ServiceGallery({
  cover,
  images,
  title,
}: {
  cover?: {url: string} | null;
  images: {id: number; url: string}[];
  title: string;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenUrls, setBrokenUrls] = useState<Record<string, true>>({});

  // The cover leads. It is the image the creator picked to represent the
  // service, and a service with a cover but no gallery must still show one.
  // A cover that is also in the gallery is not repeated.
  const media = [
    ...(cover?.url ? [{id: -1, url: cover.url}] : []),
    ...images.filter(image => image.url !== cover?.url),
  ].map(item => ({
    ...item,
    resolvedUrl: normalizeMediaUrl(item.url) || item.url,
  }));

  const safeIndex = activeIndex < media.length ? activeIndex : 0;
  const active = media[safeIndex];
  const activeBroken = active ? Boolean(brokenUrls[active.resolvedUrl]) : true;

  if (!media.length) {
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-[var(--biolink-surface-muted)] px-6 text-center text-[var(--biolink-muted-text)]">
        <span className="grid size-14 place-items-center rounded-card bg-[var(--biolink-surface-strong)] ring-1 ring-(color:--biolink-border)">
          <BriefcaseBusinessIcon className="size-5" aria-hidden="true" />
        </span>
        <span className="text-xs">
          <Trans message="Image not available" />
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex aspect-video w-full items-center justify-center overflow-hidden bg-[var(--biolink-surface-muted)]">
        {activeBroken ? (
          <div className="flex flex-col items-center gap-2 px-6 text-center text-[var(--biolink-muted-text)]">
            <span className="grid size-12 place-items-center rounded-card bg-[var(--biolink-surface-strong)] ring-1 ring-(color:--biolink-border)">
              <BriefcaseBusinessIcon className="size-5" aria-hidden="true" />
            </span>
            <span className="text-xs">
              <Trans message="Image not available" />
            </span>
          </div>
        ) : (
          <img
            src={active.resolvedUrl}
            alt={title}
            loading="eager"
            decoding="async"
            onError={() =>
              setBrokenUrls(current => ({...current, [active.resolvedUrl]: true}))
            }
            className="size-full object-contain"
          />
        )}
      </div>
      {media.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto px-5 py-1 sm:px-6">
          {media.map((image, index) => {
            const isSelected = index === safeIndex;
            const isBroken = Boolean(brokenUrls[image.resolvedUrl]);
            return (
              <button
                key={image.id}
                type="button"
                aria-current={isSelected ? 'true' : undefined}
                onClick={() => setActiveIndex(index)}
                aria-label={`${title} ${index + 1}`}
                className={cn(
                  'flex h-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 bg-[var(--biolink-surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--biolink-text)] sm:h-16',
                  isSelected
                    ? 'border-[var(--biolink-text)] opacity-100'
                    : 'border-(color:--biolink-border) opacity-75 hover:opacity-100',
                  isBroken && 'w-20',
                )}
              >
                {isBroken ? (
                  <BriefcaseBusinessIcon
                    className="size-4 text-[var(--biolink-muted-text)]"
                    aria-hidden="true"
                  />
                ) : (
                  <img
                    src={image.resolvedUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={() =>
                      setBrokenUrls(current => ({
                        ...current,
                        [image.resolvedUrl]: true,
                      }))
                    }
                    className="h-full w-auto max-w-36 object-contain"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
      <span className="sr-only">
        <Trans message="Service gallery" />
      </span>
    </div>
  );
}
