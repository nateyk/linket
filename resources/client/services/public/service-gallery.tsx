import {normalizeMediaUrl} from '@common/uploads/normalize-media-url';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import {BriefcaseBusinessIcon} from 'lucide-react';
import {useId, useState} from 'react';

export function ServiceGallery({
  cover,
  images,
  title,
}: {
  cover?: {url: string} | null;
  images: {id: number; url: string}[];
  title: string;
}) {
  const galleryLabelId = useId();
  const stageId = useId();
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

  return (
    <div className="min-w-0 rounded-t-[inherit]">
      <div
        id={stageId}
        className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-t-[inherit] bg-[var(--biolink-surface-muted)]"
      >
        {active && !brokenUrls[active.resolvedUrl] ? (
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
        ) : (
          <div className="flex flex-col items-center gap-2 px-4 text-center text-sm text-[var(--biolink-muted-text)]">
            <BriefcaseBusinessIcon className="size-6" aria-hidden="true" />
            <Trans message="Image not available" />
          </div>
        )}
      </div>
      {media.length > 1 && (
        <div
          role="group"
          aria-labelledby={galleryLabelId}
          className="flex min-w-0 snap-x snap-proximity scroll-px-4 gap-2 overflow-x-auto overscroll-x-contain px-4 py-2 sm:scroll-px-6 sm:px-6 sm:py-3"
        >
          <span id={galleryLabelId} className="sr-only">
            <Trans message="Service gallery" />
          </span>
          {media.map((image, index) => {
            const isSelected = index === safeIndex;
            const isBroken = Boolean(brokenUrls[image.resolvedUrl]);
            return (
              <button
                key={image.id}
                type="button"
                aria-current={isSelected ? 'true' : undefined}
                aria-controls={stageId}
                onClick={() => setActiveIndex(index)}
                aria-label={`${title} ${index + 1}`}
                className={cn(
                  'flex h-11 w-14 shrink-0 snap-start cursor-pointer items-center justify-center overflow-hidden rounded-card-xs border-2 transition-colors motion-reduce:transition-none bg-[var(--biolink-surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--biolink-focus)] sm:h-14 sm:w-20',
                  isSelected
                    ? 'border-[var(--biolink-interaction-accent)]'
                    : 'border-transparent hover:border-[color:color-mix(in_srgb,var(--biolink-interaction-accent)_55%,transparent)] active:border-[var(--biolink-interaction-accent)]',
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
                    className="h-full w-auto max-w-full object-contain"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
