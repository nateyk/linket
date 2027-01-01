import type {Biolink} from '@app/gen/schemas/biolink';
import type {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {apiClient, queryClient} from '@common/http/query-client';
import {biolinkSurfaceClassName} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {Empty} from '@shadcn/empty/empty';
import {
  StorefrontCardSkeleton,
  storefrontSkeletonCount,
} from '@app/short-links/renderers/biolink-renderer/storefront-loading';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import {BriefcaseBusinessIcon} from 'lucide-react';
import {useEffect, useState} from 'react';
import {ServiceCard} from './service-card';
import type {PublicService} from './service-types';

const gridClassName =
  'grid w-full grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-4 overflow-visible sm:gap-5';

type LoadState = 'loading' | 'ready' | 'error';

export function ServicesSection({
  biolink,
  appearance,
  showHeading = true,
  reuseCatalog = false,
}: {
  biolink: Biolink;
  appearance?: BiolinkAppearanceConfig | null;
  showHeading?: boolean;
  reuseCatalog?: boolean;
}) {
  const [services, setServices] = useState<PublicService[]>([]);
  const [loadState, setLoadState] = useState<LoadState>('loading');

  useEffect(() => {
    let cancelled = false;
    setLoadState('loading');

    queryClient.fetchQuery({
      queryKey: ['public-storefront', biolink.id, 'services'],
      queryFn: () =>
        apiClient.get(`/api/v1/public/stores/${biolink.id}/services`).then(response => response.data),
      retry: false,
      staleTime: reuseCatalog ? 15_000 : 0,
    })
      .then(response => {
        if (cancelled) return;
        setServices(
          ((response as {data?: PublicService[]}).data ?? []).slice(0, 6),
        );
        setLoadState('ready');
      })
      .catch(() => {
        // A failed request is not an empty shop: say so instead of claiming
        // the creator has nothing for sale.
        if (!cancelled) {
          setServices([]);
          setLoadState('error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [biolink.id, reuseCatalog]);

  const emptySurfaceClassName = cn(
    biolinkSurfaceClassName,
    'py-10',
  );

  return (
    <section className="flex min-w-0 flex-col gap-4" aria-busy={loadState === 'loading'}>
      {showHeading && (
        <h2 className="text-xl leading-tight font-semibold tracking-tight text-[var(--biolink-text)] sm:text-2xl">
          <Trans message="Services" />
        </h2>
      )}

      {loadState === 'loading' ? (
        <div className={gridClassName}>
          {Array.from({length: storefrontSkeletonCount((biolink as Biolink & {public_service_count?: number}).public_service_count)}, (_, key) => (
            <StorefrontCardSkeleton appearance={appearance ?? biolink.appearance?.config} key={key} service />
          ))}
        </div>
      ) : loadState === 'error' ? (
        <Empty.Root className={emptySurfaceClassName}>
          <Empty.Header>
            <Empty.Media
              variant="icon"
              className="bg-[var(--biolink-surface-muted)] text-[var(--biolink-text)]"
            >
              <BriefcaseBusinessIcon />
            </Empty.Media>
            <Empty.Title>
              <Trans message="Couldn't load services" />
            </Empty.Title>
            <Empty.Description className="text-[var(--biolink-muted-text)]">
              <Trans message="Refresh the page and try again." />
            </Empty.Description>
          </Empty.Header>
        </Empty.Root>
      ) : services.length ? (
        <div className={gridClassName}>
          {services.map(service => (
            <ServiceCard
              key={service.id}
              service={service}
              appearance={appearance}
            />
          ))}
        </div>
      ) : (
        <Empty.Root className={emptySurfaceClassName}>
          <Empty.Header>
            <Empty.Media
              variant="icon"
              className="bg-[var(--biolink-surface-muted)] text-[var(--biolink-text)]"
            >
              <BriefcaseBusinessIcon />
            </Empty.Media>
            <Empty.Title>
              <Trans message="No services yet" />
            </Empty.Title>
            <Empty.Description className="text-[var(--biolink-muted-text)]">
              <Trans message="Check back soon, or open the profile for more about this creator." />
            </Empty.Description>
          </Empty.Header>
        </Empty.Root>
      )}
    </section>
  );
}