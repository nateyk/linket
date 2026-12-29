import type {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {
  biolinkControlHoverClassName,
  resolveBiolinkButtonAppearance,
} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {Avatar} from '@shadcn/avatar/avatar';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Progress} from '@shadcn/progress/progress';
import {Rating} from '@shadcn/rating';
import {Separator} from '@shadcn/separator';
import {apiClient} from '@common/http/query-client';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {
  BadgeCheckIcon,
  CircleAlertIcon,
  StarIcon,
  StarOffIcon,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {Link} from 'react-router';
import {RatingStars} from './product-rating-stars';
import {accountPurchasesPath} from './account-purchases-paths';
import type {PublicDigitalProduct} from './digital-product-public-pages';

/** API payload shape from the public reviews endpoint. */
type PublicReview = {
  id: number;
  stars: number | null;
  title: string | null;
  review: string | null;
  buyer_name: string | null;
  verified?: boolean;
  created_at: string | null;
};

/**
 * Display shape modeled on Reviews1 — keep API fields mapped here so the
 * list UI stays stable if the payload grows (avatar URL, etc.).
 */
export type CustomerReview = {
  id: number;
  rating: number;
  title: string | null;
  content: string | null;
  author: {
    name: string | null;
    avatar?: string | null;
  };
  date: string | null;
  verified?: boolean;
};

type ReviewsResponse = {
  data?: PublicReview[];
  summary?: {
    average?: number | null;
    rating_stats?: {
      counts?: Record<string, number>;
      percentages?: Record<string, number>;
      total?: number;
    };
  };
};

export type ProductReviewsSummary = NonNullable<ReviewsResponse['summary']>;

const REVIEWS_PER_PAGE = 5;

function toCustomerReview(review: PublicReview): CustomerReview {
  return {
    id: review.id,
    rating: review.stars ?? 0,
    title: review.title,
    content: review.review,
    author: {
      name: review.buyer_name,
    },
    date: review.created_at,
    verified: review.verified,
  };
}

export function ProductReviewsBlock({
  product,
  biolinkId,
  appearance,
  onSummary,
}: {
  product: PublicDigitalProduct;
  biolinkId: number;
  appearance?: BiolinkAppearanceConfig | null;
  onSummary?: (summary: ProductReviewsSummary) => void;
}) {
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [summary, setSummary] = useState<ProductReviewsSummary>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const buttonAppearance = resolveBiolinkButtonAppearance(appearance);

  const baseUrl = `/api/v1/public/biolinks/${biolinkId}/digital-products/${product.id}/reviews`;
  const visibleReviews = showAllReviews
    ? reviews
    : reviews.slice(0, REVIEWS_PER_PAGE);

  const hasSummary = !loading && (summary?.rating_stats?.total ?? 0) > 0;

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const {data: payload} = await apiClient.get<ReviewsResponse>(baseUrl);
      setReviews(payload.data ?? []);
      setSummary(payload.summary);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (summary) {
      onSummary?.(summary);
    }
  }, [summary, onSummary]);

  return (
    <section
      className="@container flex w-full min-w-0 flex-col gap-6"
      aria-labelledby="product-reviews-heading"
    >
      <h2
        id="product-reviews-heading"
        className="text-lg font-semibold tracking-tight text-[var(--biolink-text)] md:text-xl"
      >
        <Trans message="Customer Reviews" />
      </h2>

      {loading && (
        <div className="text-sm text-[var(--biolink-muted-text)]" role="status">
          <Trans message="Loading reviews…" />
        </div>
      )}

      <div
        className={cn(
          'grid min-w-0 gap-6',
          !hasSummary && !reviews.length && (loading || error) && 'hidden',
          hasSummary &&
            reviews.length > 0 &&
            '@2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @2xl:items-start @2xl:gap-8',
        )}
      >
        {hasSummary && summary && <ReviewSummary summary={summary} />}

        {reviews.length > 0 && (
          <div className="min-w-0">
            {visibleReviews.map((review, index) => (
              <div key={review.id}>
                {index > 0 && (
                  <Separator className="my-5 bg-[var(--biolink-border)]" />
                )}
                <ReviewRow review={toCustomerReview(review)} />
              </div>
            ))}
            {reviews.length > visibleReviews.length && (
              <button
                type="button"
                onClick={() => setShowAllReviews(true)}
                className={cn(
                  biolinkControlHoverClassName,
                  'mt-5 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-card-xs p-3 text-sm font-medium text-[var(--biolink-text)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--biolink-focus)] focus-visible:outline-solid',
                )}
              >
                <Trans
                  message="Show all :count reviews"
                  values={{count: reviews.length}}
                />
              </button>
            )}
          </div>
        )}

        {!hasSummary && !reviews.length && !loading && !error && (
          <div className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-card border border-dashed border-[var(--biolink-border)] p-6 text-center text-sm text-[var(--biolink-muted-text)]">
            <StarOffIcon className="size-5" aria-hidden="true" />
            <Trans message="No reviews yet." />
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="flex items-center gap-3 rounded-card border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          <CircleAlertIcon className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <Trans message="Unable to load reviews." />
          </span>
          <Button
            size="sm"
            variant="ghost"
            className={buttonAppearance.className}
            style={buttonAppearance.style}
            onClick={() => void load()}
          >
            <Trans message="Retry" />
          </Button>
        </div>
      )}

      <p
        className={cn(
          'text-center text-sm text-[var(--biolink-muted-text)]',
          (loading || hasSummary || reviews.length > 0 || error) &&
            'border-t border-[var(--biolink-border)] pt-4',
        )}
      >
        <Trans message="Verified buyers can leave a review from" />{' '}
        <Link
          to={accountPurchasesPath + '?section=orders'}
          className="font-medium text-[var(--biolink-accent,var(--color-primary))] underline-offset-4 hover:underline"
        >
          <Trans message="Purchases" />
        </Link>
      </p>
    </section>
  );
}

function ReviewSummary({summary}: {summary: ProductReviewsSummary}) {
  const {trans} = useTrans();
  const {average, rating_stats: stats} = summary;
  const total = stats?.total ?? 0;

  return (
    <div className="mx-auto flex w-full max-w-xs min-w-0 flex-col gap-4">
      <div className="space-y-1.5 text-center">
        {typeof average === 'number' && Number.isFinite(average) && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span
              className="text-3xl leading-none font-semibold tracking-tight text-[var(--biolink-text)] tabular-nums"
              aria-hidden="true"
            >
              {average.toFixed(1)}
            </span>
            <Rating rating={average} size="sm" />
          </div>
        )}
        <p className="text-sm text-[var(--biolink-muted-text)]">
          <Trans
            message="[one Based on :count review|other Based on :count reviews]"
            values={{count: total}}
          />
        </p>
      </div>

      <Separator className="bg-[var(--biolink-border)]" />
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 text-sm">
        {[5, 4, 3, 2, 1].map(star => {
          const count = stats?.counts?.[star] ?? 0;
          const percentage =
            stats?.percentages?.[star] ??
            (total > 0 ? (count / total) * 100 : 0);
          return (
            <div key={star} className="contents">
              <span className="inline-flex items-center gap-1.5 text-[var(--biolink-muted-text)] tabular-nums">
                {star}
                <StarIcon
                  className="size-3.5 fill-current text-[var(--biolink-warning,var(--color-warning))]"
                  aria-hidden="true"
                />
              </span>
              <Progress.Root
                value={Math.min(100, Math.max(0, percentage))}
                aria-label={trans({
                  message: ':stars-star ratings',
                  values: {stars: star},
                })}
                className="min-w-0 gap-0"
              >
                <Progress.Track className="h-2 bg-[color-mix(in_srgb,var(--biolink-text)_14%,transparent)]">
                  <Progress.Indicator className="bg-[var(--biolink-warning,var(--color-warning))] motion-reduce:transition-none" />
                </Progress.Track>
              </Progress.Root>
              <span className="text-end text-[var(--biolink-muted-text)] tabular-nums">
                {count}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ReviewRow({review}: {review: CustomerReview}) {
  return (
    <article className="flex min-w-0 flex-col gap-2.5">
      <div>
        <RatingStars value={review.rating} />
        {review.title && (
          <h3 className="mt-2 text-sm font-semibold wrap-break-word text-[var(--biolink-text)]">
            {review.title}
          </h3>
        )}
      </div>
      {review.content && (
        <p className="text-sm leading-relaxed wrap-break-word whitespace-pre-line text-[var(--biolink-text)]">
          {review.content}
        </p>
      )}
      <div className="flex min-w-0 items-center gap-2.5">
        <Avatar.Root size="sm">
          {review.author.avatar ? (
            <Avatar.Image
              src={review.author.avatar}
              alt={review.author.name ?? undefined}
            />
          ) : null}
          <Avatar.ColorFallback>{review.author.name}</Avatar.ColorFallback>
        </Avatar.Root>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="font-medium text-[var(--biolink-text)]">
            {review.author.name ?? <Trans message="Verified buyer" />}
          </span>
          {review.verified && (
            <Badge variant="positive">
              <BadgeCheckIcon data-icon="inline-start" aria-hidden="true" />
              <Trans message="Verified Purchase" />
            </Badge>
          )}
          {review.date && (
            <>
              <span
                className="text-[var(--biolink-muted-text)]"
                aria-hidden="true"
              >
                ·
              </span>
              <time
                className="text-[var(--biolink-muted-text)]"
                dateTime={review.date}
              >
                <FormattedDate date={review.date} />
              </time>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
