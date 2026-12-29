import {PackageOpenIcon} from 'lucide-react';
import {ProductCover} from '@ui/product-cover';
import {Trans} from '@ui/i18n/trans';
import type {PublicDigitalProduct} from '../digital-product-public-pages';

export function ProductGallery({product}: {product: PublicDigitalProduct}) {
  const fallback = (
    <div className="flex size-full flex-col items-center justify-center gap-2 bg-[var(--biolink-surface-muted)] px-4 text-center text-sm text-[var(--biolink-muted-text)]">
      <PackageOpenIcon className="size-6" aria-hidden="true" />
      <Trans message="Image not available" />
    </div>
  );

  return (
    <div
      data-slot="product-gallery"
      className="relative aspect-video overflow-hidden rounded-t-[inherit] bg-[var(--biolink-surface)]"
    >
      <ProductCover
        key={product.cover?.url}
        cover={product.cover}
        alt={product.title}
        aspect=""
        className="size-full bg-[var(--biolink-surface-muted)] object-contain"
        loading="eager"
        fallback={fallback}
      />
    </div>
  );
}
