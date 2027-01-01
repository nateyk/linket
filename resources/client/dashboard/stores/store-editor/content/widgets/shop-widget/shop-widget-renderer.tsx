import {ShopWidgetConfig} from '@app/dashboard/stores/store-editor/content/widgets/shop-widget/shop-widget-dialog';
import {WidgetRendererProps} from '@app/dashboard/stores/store-editor/content/widgets/widget-renderer-props';
import {ProductCard} from '@app/digital-products/shared/product-card';
import {
  biolinkSurfaceClassName,
  resolveBiolinkButtonAppearance,
} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {apiClient, queryClient} from '@common/http/query-client';
import {Button, buttonVariants} from '@shadcn/button/button';
import {Empty} from '@shadcn/empty/empty';
import {
  StorefrontCardSkeleton,
  storefrontSkeletonCount,
} from '@app/short-links/renderers/biolink-renderer/storefront-loading';
import {Trans} from '@ui/i18n/trans';
import {message} from '@ui/i18n/message';
import {useTrans} from '@ui/i18n/use-trans';
import {formatMoney} from '@ui/i18n/format-money';
import {cn} from '@ui/utils/cn';
import {PackageIcon} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import type {ReactNode} from 'react';

type Product = {
  id: number;
  title: string;
  type?: string;
  is_course?: boolean;
  price_cents: number;
  currency: string;
  cover?: {url: string} | null;
};

// Short in-memory reuse is opt-in for public mobile navigation. Preview and
// other consumers retain their existing fresh reads.
export const PUBLIC_CATALOG_FRESH_MS = 15_000;

export function loadPublicStoreProducts(storeId: number, staleTime = 0) {
  return queryClient.fetchQuery({
    queryKey: ['public-storefront', storeId, 'digital-products'],
    queryFn: () =>
      apiClient.get(`/api/v1/public/stores/${storeId}/digital-products`).then(response => response.data),
    retry: false,
    staleTime,
  });
}

type ShopLoadState = 'loading' | 'ready' | 'error';

/**
 * Prefer 2-up; allow 3 only when the content column is wide enough.
 *
 * `auto-fill` keeps empty tracks, so a lone product stays ~½–⅓ width (a card)
 * instead of stretching full-bleed. `minmax(18rem, 1fr)` needs ~900px+ before
 * a third column fits — matching the sidebar + content storefront chrome.
 * `min(100%, …)` collapses to one column on narrow phones.
 */
const shopGridClassName =
  'grid w-full grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-4 overflow-visible sm:gap-5';

export function ShopWidgetRenderer({
  widget,
  variant,
  biolink,
  appearance,
  titleOverride,
  showHeading = true,
  reuseCatalog = false,
}: WidgetRendererProps & {
  titleOverride?: ReactNode;
  showHeading?: boolean;
  reuseCatalog?: boolean;
}) {
  const config = widget.config as ShopWidgetConfig;
  const productIds = Array.isArray(config.product_ids)
    ? config.product_ids
    : [];
  const productIdsKey = productIds.join(',');
  const storeId = biolink?.id;
  const [products, setProducts] = useState<Product[]>([]);
  const [loadState, setLoadState] = useState<ShopLoadState>('loading');
  const {trans} = useTrans();

  const loadProducts = useCallback(() => {
    if (variant !== 'biolinkPage' || !storeId) {
      return;
    }

    let cancelled = false;
    setLoadState('loading');
    loadPublicStoreProducts(storeId, reuseCatalog ? PUBLIC_CATALOG_FRESH_MS : 0)
      .then(payload => {
        if (!cancelled) {
          const payloadProducts = payload.data ?? [];
          if (!productIdsKey) {
            setProducts(payloadProducts);
            setLoadState('ready');
            return;
          }

          const visibleIds = new Set(
            productIdsKey
              .split(',')
              .filter(Boolean)
              .map(id => Number(id)),
          );

          setProducts(
            payloadProducts.filter((product: Product) =>
              visibleIds.has(product.id),
            ),
          );
          setLoadState('ready');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setProducts([]);
          setLoadState('error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [variant, storeId, productIdsKey, reuseCatalog]);

  useEffect(() => {
    return loadProducts();
  }, [loadProducts]);

  if (variant === 'editor') {
    return (
      <div className="text-sm text-muted-foreground">
        <Trans message="Items section" />
      </div>
    );
  }

  if (!biolink) {
    return null;
  }

  const buttonAppearance = resolveBiolinkButtonAppearance(
    appearance ?? biolink.appearance?.config ?? null,
  );

  const productsHeadingId = 'storefront-products-heading';
  const heading = showHeading ? (
    <div className="mb-4 flex min-w-0 flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h2
          id={productsHeadingId}
          className="truncate text-xl leading-tight font-semibold tracking-tight sm:text-2xl"
        >
          {titleOverride || config.title || <Trans message="Items" />}
        </h2>
        {loadState === 'ready' && products.length > 0 && (
          <p className="text-sm text-[var(--biolink-muted-text)]">
            {products.length === 1 ? (
              <Trans
                message=":count item for sale"
                values={{count: products.length}}
              />
            ) : (
              <Trans
                message=":count items for sale"
                values={{count: products.length}}
              />
            )}
          </p>
        )}
      </div>
    </div>
  ) : null;

  const sectionLabelProps = showHeading
    ? {'aria-labelledby': productsHeadingId}
    : {'aria-label': trans(message('Products'))};

  const emptySurfaceClassName = cn(biolinkSurfaceClassName, 'py-10');

  if (loadState === 'loading') {
    return (
      <section
        className="w-full min-w-0 overflow-visible"
        aria-busy="true"
        {...sectionLabelProps}
      >
        {heading}
        <div className={shopGridClassName}>
          {Array.from({length: storefrontSkeletonCount(biolink.public_item_count ?? (productIds.length || undefined))}, (_, key) => (
            <StorefrontCardSkeleton appearance={appearance ?? biolink.appearance?.config} key={key} />
          ))}
        </div>
      </section>
    );
  }

  if (loadState === 'error') {
    return (
      <section
        className="w-full min-w-0 overflow-visible"
        {...sectionLabelProps}
      >
        {heading}
        <Empty.Root className={emptySurfaceClassName}>
          <Empty.Header>
            <Empty.Media
              variant="icon"
              className="bg-[var(--biolink-surface-muted)] text-[var(--biolink-text)]"
            >
              <PackageIcon />
            </Empty.Media>
            <Empty.Title>
              <Trans message="Couldn't load products" />
            </Empty.Title>
            <Empty.Description className="text-[var(--biolink-muted-text)]">
              <Trans message="Try loading the products again." />
            </Empty.Description>
            <Empty.Content>
              <Button type="button" variant="outline" onClick={loadProducts}>
                <Trans message="Retry" />
              </Button>
            </Empty.Content>
          </Empty.Header>
        </Empty.Root>
      </section>
    );
  }

  if (!products.length) {
    return (
      <section
        className="w-full min-w-0 overflow-visible"
        {...sectionLabelProps}
      >
        {heading}
        <Empty.Root className={emptySurfaceClassName}>
          <Empty.Header>
            <Empty.Media
              variant="icon"
              className="bg-[var(--biolink-surface-muted)] text-[var(--biolink-text)]"
            >
              <PackageIcon />
            </Empty.Media>
            <Empty.Title>
              <Trans message="Nothing for sale yet" />
            </Empty.Title>
            <Empty.Description className="text-[var(--biolink-muted-text)]">
              <Trans message="Check back soon, or open the profile for more about this creator." />
            </Empty.Description>
          </Empty.Header>
        </Empty.Root>
      </section>
    );
  }

  return (
    <section
      className="w-full min-w-0 overflow-visible"
      {...sectionLabelProps}
    >
      {heading}
      <div className={shopGridClassName}>
        {products.map((product, index) => {
          const isCourse = product.is_course || product.type === 'course';
          const href = `${biolink.short_url}/products/${product.id}`;
          return (
            <ProductCard
              key={product.id}
              quiet
              coverLoading={index === 0 ? 'eager' : 'lazy'}
              images={product.cover?.url ? [product.cover.url] : []}
              title={product.title}
              // One CTA only: Appearance-styled details link. Title stays text so we
              // do not stack a second link to the same URL.
              price={formatMoney(product.price_cents, product.currency)}
              action={
                <a
                  href={href}
                  className={cn(
                    buttonVariants({variant: 'ghost', size: 'sm'}),
                    buttonAppearance.className,
                    'ms-auto h-auto max-w-full shrink-0 whitespace-normal break-words [overflow-wrap:anywhere] text-center min-h-9 pointer-coarse:min-h-11',
                  )}
                  style={buttonAppearance.style}
                  aria-label={trans(
                    isCourse
                      ? message('View course: :title', {values: {title: product.title}})
                      : message('View product: :title', {values: {title: product.title}}),
                  )}
                >
                  {isCourse ? (
                    <Trans message="View course" />
                  ) : (
                    <Trans message="View product" />
                  )}
                </a>
              }
              imageFallback={
                <div className="flex h-full w-full items-center justify-center bg-[var(--biolink-surface-muted)] text-[var(--biolink-muted-text)]">
                  <PackageIcon className="size-8 opacity-65" />
                </div>
              }
              classNames={{
                root: biolinkSurfaceClassName,
                // Keep ProductCard's default aspect-video — portrait 4/5
                // stretched landscape covers into a tall distorted frame.
                media: 'bg-[var(--biolink-surface-muted)]',
                body: 'min-w-0 gap-3 p-4',
                title:
                  'line-clamp-none [overflow-wrap:anywhere] text-base leading-snug font-semibold text-[var(--biolink-text)] sm:text-lg',
                price:
                  'min-w-0 text-base leading-snug font-semibold tracking-tight text-[var(--biolink-text)] tabular-nums [overflow-wrap:anywhere] sm:text-lg',
                footer: 'flex-wrap gap-x-3 gap-y-2 pt-0.5',
              }}
            />
          );
        })}
      </div>
    </section>
  );
}
