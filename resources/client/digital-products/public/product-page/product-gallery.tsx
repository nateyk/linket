import {biolinkSurfaceEdgeClassName} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {PackageOpenIcon} from 'lucide-react';
import {ProductCover} from '@ui/product-cover';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import type {PublicDigitalProduct} from '../digital-product-public-pages';
import {productTypeIcon, ProductTypeLabel} from './product-type';

export function ProductGallery({product}: {product: PublicDigitalProduct}) {
  const TypeIcon = productTypeIcon(product.type);

  const fallback = (
    <div className="flex size-full flex-col items-center justify-center gap-2 bg-[var(--biolink-surface-muted)] px-4 text-center text-sm text-[var(--biolink-muted-text)]">
      <PackageOpenIcon className="size-6" aria-hidden="true" />
      <Trans message="Image not available" />
    </div>
  );

  return (
    <div className="relative aspect-video overflow-hidden rounded-t-[inherit] bg-[var(--biolink-surface)]">
      <ProductCover
        key={product.cover?.url}
        cover={product.cover}
        alt={product.title}
        aspect=""
        className="size-full bg-[var(--biolink-surface-muted)] object-contain"
        loading="eager"
        fallback={fallback}
      />

      {!product.is_course && (
        <span
          className={cn(
            'absolute start-3 top-3 inline-flex min-h-6 items-center gap-1.5 rounded-badge bg-[var(--biolink-surface-solid)] px-2 text-xs font-medium text-[var(--biolink-text)] sm:start-4 sm:top-4',
            biolinkSurfaceEdgeClassName,
          )}
        >
          <TypeIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <ProductTypeLabel type={product.type} />
        </span>
      )}
    </div>
  );
}
