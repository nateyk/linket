import {Trans} from '@ui/i18n/trans';
import type {ReactNode} from 'react';
import {
  FileDownIcon,
  type LucideIcon,
} from 'lucide-react';
import type {
  PublicBiolink,
  PublicCreator,
  PublicDigitalProduct,
} from '../digital-product-public-pages';
import type {ProductReviewsSummary} from '../product-reviews-block';
import {RatingStars} from '../product-rating-stars';
import {CreatorIdentity} from './creator-identity';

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
  const isCourse = !!product.is_course;
  const average = reviews?.average;
  const reviewCount = reviews?.rating_stats?.total ?? 0;
  const showRating = typeof average === 'number' && reviewCount > 0;

  const filesChip =
    !isCourse && typeof product.files_count === 'number' ? (
      <StatChip icon={FileDownIcon}>
        <Trans
          message="[one :count file|other :count files]"
          values={{count: product.files_count}}
        />
      </StatChip>
    ) : null;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {isCourse && (
        <p className="text-sm font-medium text-[var(--biolink-muted-text)]">
          <Trans message="Course" />
        </p>
      )}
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
        {filesChip}
      </div>


    </div>
  );
}

function StatChip({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--biolink-muted-text)]">
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}
