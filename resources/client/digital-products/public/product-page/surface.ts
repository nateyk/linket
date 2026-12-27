import {
  biolinkControlHoverClassName,
  biolinkSurfaceClassName,
} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {cn} from '@ui/utils/cn';

export const biolinkSurfaceCard = cn(
  biolinkSurfaceClassName,
  'gap-0 overflow-hidden py-0',
);

export const biolinkSurfaceContent = 'flex min-w-0 flex-col gap-5 p-5 sm:p-6';

export const biolinkSectionTitle =
  'text-lg font-semibold tracking-tight text-[var(--biolink-text,var(--color-foreground))]';

export const biolinkLineTabsScrollClassName =
  'min-w-0 overflow-x-auto overscroll-x-contain rounded-[inherit]';

export const biolinkLineTabsListClassName =
  'h-auto w-max max-w-none min-w-full items-stretch justify-start gap-0 rounded-none border-b border-[color:var(--biolink-border)] bg-transparent px-1.5 pt-1 pb-0 group-data-horizontal/tabs:h-auto';

export const biolinkLineTabClassName = cn(
  biolinkControlHoverClassName,
  'h-auto min-h-11 flex-none cursor-pointer rounded-t-card-xs rounded-b-none px-3 py-2 leading-snug text-[var(--biolink-text)] hover:text-[var(--biolink-text)] focus-visible:outline-offset-[-3px] focus-visible:outline-[var(--biolink-focus)] group-data-[variant=line]/tabs-list:data-active:text-[var(--biolink-text)]',
  'after:pointer-events-none after:absolute after:inset-x-2 after:bottom-[-1px] after:h-0.5 after:bg-[var(--biolink-interaction-accent)] after:opacity-0 data-active:after:opacity-100',
  'data-active:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_9%,transparent)] data-active:hover:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_13%,transparent)] data-active:active:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_19%,transparent)]',
);

export const biolinkTabPanelClassName =
  'min-w-0 [overflow-wrap:anywhere] focus-visible:outline-solid focus-visible:outline-[var(--biolink-focus)]';

export const biolinkAccordionRoot = 'min-w-0 gap-2';

export const biolinkAccordionItem =
  'min-w-0 overflow-hidden rounded-card-sm border! border-[color:var(--biolink-border)] transition-colors data-open:border-[color:color-mix(in_srgb,var(--biolink-interaction-accent)_32%,var(--biolink-border))] motion-reduce:transition-none';

export const biolinkAccordionTrigger = cn(
  biolinkControlHoverClassName,
  'min-h-11 min-w-0 cursor-pointer gap-3 rounded-none focus-visible:outline-offset-[-3px] px-4 py-3 text-start text-[var(--biolink-text)] [overflow-wrap:anywhere] no-underline group-data-[variant=default]/accordion:hover:no-underline focus-visible:outline-[var(--biolink-focus)] **:data-[slot=accordion-trigger-icon]:text-current',
  'aria-expanded:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_5%,transparent)] aria-expanded:hover:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_9%,transparent)] aria-expanded:active:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_13%,transparent)]',
);

export const biolinkAccordionContent =
  'min-w-0 border-t border-[color:var(--biolink-border)] px-4 pt-3 pb-4 text-sm leading-6 text-[var(--biolink-muted-text)] [overflow-wrap:anywhere]';
