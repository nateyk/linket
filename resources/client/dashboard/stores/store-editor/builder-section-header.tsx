import {useSectionLabelIds} from '@app/dashboard/stores/store-editor/section-accordion-trigger';
import {cn} from '@ui/utils/cn';
import type {LucideIcon} from 'lucide-react';
import type {ReactNode} from 'react';

interface BuilderSectionHeaderProps {
  icon: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  trailing?: ReactNode;
  isComplete?: boolean;
  compact?: boolean;
}

export function BuilderSectionHeader({
  icon: Icon,
  title,
  description,
  trailing,
  isComplete = false,
  compact = false,
}: BuilderSectionHeaderProps) {
  const labelIds = useSectionLabelIds();

  return (
    <span
      className={cn(
        'flex min-w-0 flex-1 gap-3',
        compact ? 'items-center' : 'items-start py-1',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex shrink-0 items-center justify-center',
          compact && 'text-muted-foreground',
          !compact && 'size-9 rounded-card-sm',
          // Complete stays muted + primary ink — no loud primary wash.
          !compact &&
            (isComplete
              ? 'bg-muted text-foreground'
              : 'bg-muted/70 text-muted-foreground'),
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-start">
        <span
          id={labelIds?.titleId}
          className={cn('text-sm leading-5 font-medium', !compact && 'truncate')}
        >
          {title}
        </span>
        {description && (
          <span
            id={labelIds?.descriptionId}
            className={cn(
              'text-xs leading-4 text-muted-foreground',
              !compact && 'line-clamp-2 font-medium',
            )}
          >
            {description}
          </span>
        )}
      </span>
      {trailing && (
        <span
          aria-hidden={compact || undefined}
          className={cn('shrink-0', !compact && 'mt-1')}
        >
          {trailing}
        </span>
      )}
    </span>
  );
}
