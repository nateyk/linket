import {FilterOperator} from '@common/datatable/filters/backend-filter';
import {Button} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';

const itemViews = [
  {key: 'all', counter: 'total', label: 'All items'},
  {key: 'pending_approval', counter: 'pending_approval', label: 'Pending review'},
  {key: 'updated', counter: 'updated', label: 'Updates pending'},
  {key: 'published', counter: 'published', label: 'Approved (no updates)'},
  {key: 'draft', counter: 'draft', label: 'Draft'},
  {key: 'rejected', counter: 'rejected', label: 'Rejected'},
  {key: 'archived', counter: 'archived', label: 'Archived'},
  // Approved includes both published and approved items awaiting update review.
  {key: 'approved', counter: 'approved', label: 'Approved (all)'},
] as const;

export function reviewQueueKey(scope: unknown, status: string) {
  if (scope === 'updated' || scope === 'published') return scope;
  return itemViews.some(view => view.key === status) ? status : 'all';
}

export function reviewQueueState(next: string) {
  return {
    status: next === 'all' || next === 'updated'
      ? null
      : {value: next, operator: FilterOperator.eq},
    scope: next === 'updated' ? 'updated' : null,
  };
}

export function ItemReviewQueue({
  counters,
  active,
  onSelect,
}: {
  counters: Record<string, {total: number}>;
  active: string;
  onSelect: (key: string) => void;
}) {
  const {trans} = useTrans();
  return (
    <div
      role="group"
      aria-label={trans({message: 'Item views'})}
      className="flex min-w-0 flex-wrap items-center gap-1 rounded-card border bg-card p-1"
    >
      {itemViews.map(view => (
        <Button
          key={view.key}
          size="sm"
          variant="ghost"
          aria-pressed={active === view.key}
          className={`min-h-9 gap-1.5 px-2 ${active === view.key ? 'bg-muted font-semibold' : ''}`}
          onClick={() => onSelect(view.key)}
        >
          <Trans message={view.label} />{' '}
          <span className="rounded-button bg-muted px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground">
            {counters[view.counter]?.total ?? '—'}
          </span>
        </Button>
      ))}
    </div>
  );
}
