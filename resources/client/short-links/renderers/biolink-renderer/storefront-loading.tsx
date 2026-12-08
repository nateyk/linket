import {Skeleton} from '@shadcn/skeleton/skeleton';
import {cn} from '@ui/utils/cn';
import {biolinkSurfaceClassName} from './biolink-appearance';

const placeholderClassName =
  'animate-none motion-safe:animate-pulse bg-[color-mix(in_srgb,var(--biolink-text)_12%,var(--biolink-surface))]';

/** Match the public ProductCard anatomy without inventing content or actions. */
export function StorefrontCardSkeleton({service = false}: {service?: boolean}) {
  return (
    <div
      aria-hidden="true"
      data-slot="storefront-card-skeleton"
      className={cn(
        biolinkSurfaceClassName,
        'flex h-full w-full flex-col overflow-hidden',
      )}
    >
      <Skeleton className={cn(placeholderClassName, 'aspect-video w-full rounded-none')} />
      <div className={cn('flex flex-1 flex-col p-4', service ? 'gap-4' : 'gap-3')}>
        <Skeleton className={cn(placeholderClassName, 'h-5 w-3/4 rounded-card-xs sm:h-6')} />
        <div className="mt-auto flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            {service && <Skeleton className={cn(placeholderClassName, 'h-3 w-14 rounded-card-xs')} />}
            <Skeleton className={cn(placeholderClassName, 'h-5 w-20 rounded-card-xs sm:h-6')} />
          </div>
          <Skeleton className={cn(placeholderClassName, 'h-9 w-16 shrink-0 rounded-button pointer-coarse:h-11')} />
        </div>
      </div>
    </div>
  );
}

/** Reserve only a small initial batch, never more than the known catalog size. */
export function storefrontSkeletonCount(count?: number): number {
  return typeof count === 'number' && Number.isFinite(count)
    ? Math.min(3, Math.max(0, Math.floor(count)))
    : 2;
}
