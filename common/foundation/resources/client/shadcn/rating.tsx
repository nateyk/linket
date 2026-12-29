import {
  RadioGroup,
  RadioGroupItem,
} from '@shadcn/forms/radio-group/radio-group';
import {message} from '@ui/i18n/message';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {StarIcon} from 'lucide-react';

const starSizeClasses = {
  sm: 'size-4',
  md: 'size-5',
  lg: 'size-6',
} as const;

export interface RatingProps {
  /** Rating value between `0` and `max`. Supports fractional values (e.g. `4.6`). */
  rating: number;
  /** Maximum number of stars. Defaults to `5`. */
  max?: number;
  /** Star icon size preset. */
  size?: keyof typeof starSizeClasses;
  /** Optional class override for individual star icons. */
  starClassName?: string;
  className?: string;
  /** Enable a keyboard-accessible, whole-star rating input. */
  editable?: boolean;
  /** Called when the user chooses a different integer rating. */
  onRatingChange?: (rating: number) => void;
  disabled?: boolean;
  'aria-label'?: string;
  'aria-describedby'?: string;
}

/**
 * Token-driven fractional rating display or accessible whole-star rating input.
 */
export function Rating({
  rating,
  max = 5,
  size = 'sm',
  starClassName,
  className,
  editable = false,
  onRatingChange,
  disabled,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: RatingProps) {
  const clamped = Math.min(
    max,
    Math.max(0, Number.isFinite(rating) ? rating : 0),
  );
  const sizeClass = starSizeClasses[size];

  if (editable) {
    return (
      <EditableRating
        rating={Math.round(clamped)}
        max={max}
        size={size}
        starClassName={starClassName}
        className={className}
        onRatingChange={onRatingChange}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
      />
    );
  }

  return (
    <div
      data-slot="rating"
      className={cn('inline-flex items-center gap-0.5', className)}
      role="img"
      aria-label={
        ariaLabel ??
        `${Number.isInteger(clamped) ? clamped : clamped.toFixed(1)} / ${max}`
      }
      aria-describedby={ariaDescribedBy}
    >
      {Array.from({length: max}, (_, index) => {
        const fill = Math.min(1, Math.max(0, clamped - index));
        return (
          <span
            key={index}
            className={cn(
              'relative inline-flex shrink-0',
              sizeClass,
              starClassName,
            )}
            aria-hidden="true"
          >
            <StarIcon
              className={cn(
                sizeClass,
                'shrink-0 fill-current stroke-none text-[var(--biolink-muted-text,var(--color-muted-foreground))]/25',
                starClassName,
              )}
            />
            {fill > 0 && (
              <span
                className="absolute inset-y-0 start-0 overflow-hidden"
                style={{width: `${fill * 100}%`}}
              >
                <StarIcon
                  className={cn(
                    sizeClass,
                    'shrink-0 fill-current stroke-none text-[var(--biolink-warning,var(--color-warning))]',
                    starClassName,
                  )}
                />
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

function EditableRating({
  rating,
  max = 5,
  size = 'sm',
  starClassName,
  className,
  onRatingChange,
  disabled,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: RatingProps) {
  const {trans} = useTrans();

  return (
    <RadioGroup
      data-slot="rating-input"
      orientation="horizontal"
      value={String(rating)}
      onValueChange={next => onRatingChange?.(Number(next))}
      aria-label={ariaLabel ?? trans(message('Star rating'))}
      aria-describedby={ariaDescribedBy}
      disabled={disabled}
      className={cn('w-auto max-w-full justify-center gap-0', className)}
    >
      {Array.from({length: max}, (_, index) => {
        const value = index + 1;
        const filled = value <= rating;
        return (
          <RadioGroupItem
            key={value}
            value={String(value)}
            aria-label={trans({
              message: '[one :value star|other :value stars]',
              values: {value, count: value},
            })}
            className="size-11 cursor-pointer items-center justify-center rounded-button border-none bg-transparent after:hidden hover:bg-accent focus-visible:ring-offset-0"
          >
            <StarIcon
              aria-hidden="true"
              className={cn(
                starSizeClasses[size],
                filled
                  ? 'fill-current text-[var(--biolink-warning,var(--color-warning))]'
                  : 'text-muted-foreground',
                starClassName,
              )}
            />
          </RadioGroupItem>
        );
      })}
    </RadioGroup>
  );
}

export default Rating;
