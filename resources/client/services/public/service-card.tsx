import type {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {ProductCard} from '@app/digital-products/shared/product-card';
import {
  biolinkSurfaceClassName,
  resolveBiolinkButtonAppearance,
} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {buttonVariants} from '@shadcn/button/button';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {BriefcaseBusinessIcon} from 'lucide-react';
import {serviceStartingPrice} from './service-price';
import type {PublicService} from './service-types';

/**
 * Clean storefront service showcase card built on the shared ProductCard
 * anatomy: unobstructed cover, title, starting price (or quote CTA), and View.
 */
export function ServiceCard({
  service,
  appearance,
}: {
  service: PublicService;
  appearance?: BiolinkAppearanceConfig | null;
}) {
  const {trans} = useTrans();
  const price = serviceStartingPrice(service);
  const buttonAppearance = resolveBiolinkButtonAppearance(appearance);

  const fallback = (
    <div className="flex size-full items-center justify-center bg-[var(--biolink-surface-muted)] text-[var(--biolink-muted-text)]">
      <BriefcaseBusinessIcon className="size-8 opacity-65" aria-hidden="true" />
    </div>
  );

  return (
    <ProductCard
      quiet
      images={service.cover?.url ? [service.cover.url] : []}
      title={service.title}
      price={
        price ? (
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-xs leading-tight font-medium text-[var(--biolink-muted-text)]">
              <Trans message="Starting at" />
            </span>
            <span>{price}</span>
          </span>
        ) : (
          <Trans message="Request a quote" />
        )
      }
      action={
        <a
          href={service.public_url}
          className={cn(
            buttonVariants({variant: 'ghost', size: 'sm'}),
            buttonAppearance.className,
            'h-auto text-center min-h-9 max-w-[45%] [overflow-wrap:anywhere] whitespace-normal pointer-coarse:min-h-11',
          )}
          style={buttonAppearance.style}
          aria-label={trans(
            message('View service: :title', {values: {title: service.title}}),
          )}
        >
          <Trans message="View service" />
        </a>
      }
      imageFallback={fallback}
      classNames={{
        root: biolinkSurfaceClassName,
        media: 'bg-[var(--biolink-surface-muted)]',
        body: 'gap-4 p-4',
        title:
          'line-clamp-none text-base leading-snug font-semibold text-[var(--biolink-text)] [overflow-wrap:anywhere] sm:text-lg',
        price:
          'min-w-0 text-base leading-tight font-semibold tracking-tight text-[var(--biolink-text)] tabular-nums [overflow-wrap:anywhere] sm:text-lg',
        footer: 'items-end gap-3 pt-0',
      }}
    />
  );
}
