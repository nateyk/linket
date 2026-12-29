import {Trans} from '@ui/i18n/trans';
import {biolinkSurfaceEdgeClassName} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {cn} from '@ui/utils/cn';
import type {
  PublicBiolink,
  PublicCreator,
  PublicDigitalProduct,
} from '../digital-product-public-pages';
import type {ProductReviewsSummary} from '../product-reviews-block';
import {RatingStars} from '../product-rating-stars';
import {CreatorIdentity} from './creator-identity';
import {productTypeIcon, ProductTypeLabel} from './product-type';

export function ProductSummary({
  product,
  creator,
  biolink,
  reviews,
}: {
  product: PublicDigitalProduct;
  creator?: PublicCreator | null;
  biolink: PublicBiolink;
  reviews?: ProductReviewsSummary;
}) {
  const type = product.is_course ? 'course' : product.type;
  const TypeIcon = productTypeIcon(type);
  const average = reviews?.average;
  const reviewCount = reviews?.rating_stats?.total ?? 0;
  const showRating = typeof average === 'number' && reviewCount > 0;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h1 className="min-w-0 text-2xl leading-[1.25] font-semibold tracking-tight text-pretty [overflow-wrap:anywhere] sm:text-3xl">
        {product.title}
      </h1>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {showRating && (
          <div className="flex items-center gap-2 text-sm">
            <RatingStars value={average} />
            <span className="font-medium text-[var(--biolink-text)]">
              {average.toFixed(1)}
            </span>
            <span className="text-[var(--biolink-muted-text)]">
              (<Trans message=":count reviews" values={{count: reviewCount}} />)
            </span>
          </div>
        )}
        <CreatorIdentity creator={creator} biolink={biolink} />
        <span
          data-slot="product-type-badge"
          className={cn(
            'inline-flex min-h-6 w-fit items-center gap-1.5 rounded-badge bg-[var(--biolink-surface-solid)] px-2 text-xs font-medium text-[var(--biolink-text)]',
            biolinkSurfaceEdgeClassName,
          )}
        >
          <TypeIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <ProductTypeLabel type={type} />
        </span>
      </div>
    </div>
  );
}
