import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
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
import {productDeck} from './product-description';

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

  // Creator-authored description, distilled to a lead line. Renders nothing
  // when the description is empty so there is no blank box under the H1.
  const deck = productDeck(product.description);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {isCourse && (
        <p className="text-sm font-medium text-[var(--biolink-muted-text)]">
          <Trans message="Course" />
        </p>
      )}
      <h1
        className={cn(
          'max-w-3xl leading-tight font-semibold tracking-tight text-balance break-words [overflow-wrap:anywhere]',
          isCourse ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl',
        )}
      >
        {product.title}
      </h1>

      {deck && (
        <p className="max-w-[70ch] text-base leading-6 text-[var(--biolink-muted-text)] break-words [overflow-wrap:anywhere]">
          {deck}
        </p>
      )}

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
