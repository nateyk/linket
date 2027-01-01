import type {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {cn} from '@ui/utils/cn';
import {biolinkSurfaceClassName, resolveBiolinkContainerRadius, resolveBiolinkPublicAppearanceStyle} from './biolink-appearance';
import {getCreatorProfileConfig, isCreatorProfileBiolink} from '@app/dashboard/stores/store-editor/creator-profile-types';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {FullPageLoader} from '@ui/progress/full-page-loader';
import {Trans} from '@ui/i18n/trans';
import {useEffect, useState} from 'react';

function DashboardHydrationFallback() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 15000);
    return () => window.clearTimeout(timer);
  }, []);
  if (!slow) return <FullPageLoader screen />;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <p role="status"><Trans message="The page is taking longer than expected." /></p>
      <button type="button" className="rounded-card-sm border border-border px-4 py-2" onClick={() => window.location.reload()}>
        <Trans message="Retry" />
      </button>
    </div>
  );
}

const placeholderClassName =
  'animate-none motion-safe:animate-pulse bg-[color-mix(in_srgb,var(--biolink-text)_12%,var(--biolink-surface))]';

/** Match the public ProductCard anatomy without inventing content or actions. */
export function StorefrontCardSkeleton({service = false, appearance}: {
  service?: boolean;
  appearance?: BiolinkAppearanceConfig | null;
}) {
  return (
    <div
      aria-hidden="true"
      data-slot="storefront-card-skeleton"
      className={cn(
        biolinkSurfaceClassName,
        resolveBiolinkContainerRadius(appearance ?? null).className,
        'flex h-full w-full flex-col overflow-hidden',
      )}
    >
      <Skeleton className={cn('aspect-video w-full animate-none rounded-none bg-[color-mix(in_srgb,var(--biolink-text)_6%,var(--biolink-surface))]')} />
      <div className={cn('flex flex-1 flex-col p-4', service ? 'gap-4' : 'gap-3')}>
        <Skeleton className={cn(placeholderClassName, 'h-5 w-3/4 rounded-card-xs sm:h-6')} />
        <div className="mt-auto flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            {service && <Skeleton className={cn(placeholderClassName, 'h-3 w-14 rounded-card-xs')} />}
            <Skeleton className={cn(placeholderClassName, 'h-5 w-20 rounded-card-xs sm:h-6')} />
          </div>
          <Skeleton className={cn(placeholderClassName, 'h-9 w-20 shrink-0 rounded-button pointer-coarse:h-11')} />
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

/** The profile is already bootstrapped; this is only for the lazy route chunk. */
export function StorefrontHydrationFallback() {
  const loaders = getBootstrapData().loaders;
  const store = loaders?.linkeablePage?.data;
  if (
    !store ||
    store.model_type !== 'biolink' ||
    store.password ||
    !isCreatorProfileBiolink(store) ||
    loaders?.digitalProductPage ||
    loaders?.digitalProductOrderSuccessPage ||
    loaders?.servicePage
  ) {
    return typeof window !== 'undefined' && window.location.pathname.startsWith('/dashboard')
      ? <DashboardHydrationFallback />
      : <FullPageLoader screen />;
  }

  const appearance = store.appearance?.config ?? null;
  const profile = getCreatorProfileConfig(store);
  const showsMessagingAction =
    store.native_messaging_enabled === true &&
    profile.allow_customer_messages !== false;
  const productCount = store.public_item_count ?? 0;
  const serviceCount = (store as typeof store & {public_service_count?: number}).public_service_count ?? 0;
  const requested = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('section');
  const catalog = requested === 'profile' || requested === 'about'
    ? null
    : requested === 'services' && serviceCount > 0
      ? 'services'
      : productCount > 0 ? 'products' : serviceCount > 0 ? 'services' : null;
  // On mobile, a bare storefront link lands on Profile; catalog skeletons
  // should only occupy the mobile first paint for an explicit valid deep link.
  const mobileCatalog = (requested === 'products' && productCount > 0) ||
    (requested === 'services' && serviceCount > 0);
  const radius = resolveBiolinkContainerRadius(appearance);

  return (
    <div className="@container min-h-screen bg-background" style={resolveBiolinkPublicAppearanceStyle(appearance)}>
      <main aria-busy="true" aria-label={store.name} className="mx-auto grid w-full max-w-7xl gap-6 px-4 pt-[max(1.25rem,var(--safe-top,env(safe-area-inset-top,0px)))] pb-24 sm:px-6 sm:pt-8 @4xl:grid-cols-[360px_minmax(0,1fr)] @4xl:items-start @4xl:gap-8 @4xl:px-8 @4xl:py-10">
        <div aria-hidden="true" className={cn(biolinkSurfaceClassName, radius.className, 'min-w-0 overflow-hidden', mobileCatalog && 'hidden @4xl:block')}>
          <Skeleton className={cn(placeholderClassName, 'aspect-[3/1] w-full rounded-none')} />
          <div className="px-4 pb-4 sm:px-5 sm:pb-5">
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-3 sm:gap-4">
              <Skeleton className={cn(placeholderClassName, 'relative -mt-10 size-22 ring-2 ring-[var(--biolink-surface-edge)]', radius.avatarClassName)} />
              <div className="flex min-w-0 flex-col gap-1 pb-0.5">
                <Skeleton className={cn(placeholderClassName, 'h-6 w-4/5 rounded-card-xs sm:h-7')} />
                {(profile.profile_title || profile.headline) && <Skeleton className={cn(placeholderClassName, 'h-4 w-2/3 rounded-card-xs')} />}
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-4">
              {showsMessagingAction && <Skeleton className={cn(placeholderClassName, 'h-11 w-full rounded-button @4xl:w-40')} />}
              {profile.bio && <div className="flex flex-col gap-2"><Skeleton className={cn(placeholderClassName, 'h-4 w-full rounded-card-xs')} /><Skeleton className={cn(placeholderClassName, 'h-4 w-2/3 rounded-card-xs')} /></div>}
              {profile.skills.length > 0 && <div className="flex flex-wrap gap-1.5">{profile.skills.slice(0, 4).map((skill, index) => <Skeleton key={`${skill}-${index}`} className={cn(placeholderClassName, 'h-6 w-14 rounded-badge')} />)}</div>}
            </div>
          </div>
        </div>
        {catalog && (
          <div aria-hidden="true" className={cn('min-w-0', !mobileCatalog && 'hidden @4xl:block')}>
            <Skeleton className={cn(placeholderClassName, 'mb-4 h-6 w-28 rounded-card-xs')} />
            <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-4 sm:gap-5">
              {Array.from({length: storefrontSkeletonCount(catalog === 'services' ? serviceCount : productCount)}, (_, key) => <StorefrontCardSkeleton key={key} appearance={appearance} service={catalog === 'services'} />)}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
