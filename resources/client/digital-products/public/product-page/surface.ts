import {biolinkSurfaceClassName} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {cn} from '@ui/utils/cn';

export const biolinkSurfaceCard = cn(
  biolinkSurfaceClassName,
  'gap-0 overflow-hidden py-0',
);

export const biolinkSurfaceContent = 'flex min-w-0 flex-col gap-5 p-5 sm:p-6';

export const biolinkSectionTitle =
  'text-lg font-semibold tracking-tight text-[var(--biolink-text,var(--color-foreground))]';

/** Filled disclosure rows inherit the storefront's radius and color tokens.
 * Keep the outer card's appearance shadow on the card, not each inner row.
 */
export const biolinkAccordionRoot = 'min-w-0 gap-2';

export const biolinkAccordionItem =
  'min-w-0 rounded-card-sm border! border-[color:var(--biolink-border)]';

export const biolinkAccordionTrigger =
  'min-h-11 min-w-0 cursor-pointer gap-3 bg-[var(--biolink-surface-muted)] px-4 py-3 text-start text-[var(--biolink-text)] no-underline hover:no-underline group-data-[variant=default]/accordion:hover:no-underline focus-visible:no-underline hover:text-[color:var(--biolink-accent)] focus-visible:text-[color:var(--biolink-accent)] focus-visible:outline-[var(--biolink-focus)] **:data-[slot=accordion-trigger-icon]:text-current';

export const biolinkAccordionContent =
  'min-w-0 border-t border-[color:var(--biolink-border)] px-4 pt-3 pb-4 text-sm leading-6 text-[var(--biolink-muted-text)] [overflow-wrap:anywhere]';
