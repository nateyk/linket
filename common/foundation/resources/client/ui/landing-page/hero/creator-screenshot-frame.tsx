import type {LandingPageImageConfig} from '@common/ui/landing-page/landing-page-config';
import {getAssetUrl} from '@ui/utils/urls/get-asset-url';
import {LinkIcon, PanelsTopLeftIcon} from 'lucide-react';

export function CreatorScreenshotFrame({
  image,
  alt,
  eager = false,
}: {
  image: LandingPageImageConfig;
  alt?: string;
  eager?: boolean;
}) {
  return (
    <figure className="overflow-hidden rounded-card border border-border bg-card text-card-foreground shadow-xl">
      <div className="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-3 sm:px-5">
        <div aria-hidden="true" className="hidden items-center gap-1.5 sm:flex">
          <span className="size-2.5 rounded-full bg-muted-foreground/35" />
          <span className="size-2.5 rounded-full bg-muted-foreground/25" />
          <span className="size-2.5 rounded-full bg-muted-foreground/15" />
        </div>
        <div className="mx-auto flex min-w-0 items-center gap-2 rounded-full border border-border bg-background px-4 py-1 text-xs text-muted-foreground sm:min-w-64">
          <LinkIcon aria-hidden="true" className="size-3.5 shrink-0" />
          <span>link.et/selamstudio</span>
        </div>
        <PanelsTopLeftIcon aria-hidden="true" className="hidden size-4 text-muted-foreground sm:block" />
      </div>
      <img
        src={getAssetUrl(image.src)}
        alt={alt?.trim() || 'Linket storefront preview'}
        width={image.width}
        height={image.height}
        fetchPriority={eager ? 'high' : undefined}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className="block h-auto w-full"
      />
    </figure>
  );
}
