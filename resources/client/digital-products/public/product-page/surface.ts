import {biolinkSurfaceClassName} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {cn} from '@ui/utils/cn';

export const biolinkSurfaceCard = cn(
  biolinkSurfaceClassName,
  'gap-0 overflow-hidden py-0',
);

export const biolinkSurfaceContent = 'flex min-w-0 flex-col gap-5 p-5 sm:p-6';

export const biolinkSectionTitle =
  'text-lg font-semibold tracking-tight text-[var(--biolink-text,var(--color-foreground))]';
