import {Button} from '@shadcn/button/button';
import {Select} from '@shadcn/forms/select/select';
import {Progress} from '@shadcn/progress/progress';
import {Separator} from '@shadcn/separator';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {CheckIcon} from 'lucide-react';

export interface CreatorStep<Id extends string> {
  id: Id;
  title: string;
  description: string;
}

interface CreatorStepsProps<Id extends string> {
  steps: readonly CreatorStep<Id>[];
  active: Id;
  completed: Readonly<Record<Id, boolean>>;
  onSelect: (id: Id) => void;
  ariaLabel: string;
  columns: 'grid-cols-4' | 'grid-cols-5';
  id?: string;
  testId?: string;
  heading?: string;
  progressLabel?: string;
  targetIds?: Partial<Record<Id, string>>;
}

/**
 * One connected step navigation for Product and Service creation.
 * Navigation is non-linear and never changes saved form data by itself.
 * The parent editor owns rendering, focus, validation and persistence.
 *
 * Mobile: compact progress with a picker for direct step navigation.
 * Desktop: a vertical rail with descriptions and completion states.
 */
export function CreatorSteps<Id extends string>({
  steps,
  active,
  completed,
  onSelect,
  ariaLabel,
  id,
  testId,
  heading,
  progressLabel,
  targetIds,
}: CreatorStepsProps<Id>) {
  const {trans} = useTrans();
  const activeIndex = steps.findIndex(step => step.id === active);
  const stepIndex = Math.max(0, activeIndex);
  const currentStep = steps[stepIndex];
  const progressPercent = steps.length > 0 ? ((stepIndex + 1) / steps.length) * 100 : 0;
  const mobileStepLabel =
    progressLabel ??
    trans({
      message: 'Step :current of :total',
      values: {current: stepIndex + 1, total: steps.length},
    });

  return (
    <>
      <div
        data-slot="creator-steps-mobile"
        className="flex min-w-0 flex-col gap-2.5 rounded-card bg-card p-3.5 ring-1 ring-foreground/10 lg:hidden"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-1.5">
            {heading && (
              <span className="text-sm font-semibold text-foreground">
                {heading}
              </span>
            )}
            {currentStep && (
              <span
                className={cn(
                  'truncate text-sm',
                  heading
                    ? 'font-medium text-primary'
                    : 'font-semibold text-foreground',
                )}
              >
                {heading ? `· ${currentStep.title}` : currentStep.title}
              </span>
            )}
          </div>
          <span className="shrink-0 text-xs font-medium tabular-nums text-primary">
            {mobileStepLabel}
          </span>
        </div>
        <Progress.Root
          value={progressPercent}
          className="w-full"
          aria-label={ariaLabel}
        >
          <Progress.Track className="h-2">
            <Progress.Indicator className="bg-primary" />
          </Progress.Track>
        </Progress.Root>
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            <Trans message="Jump to step" />
          </span>
          <Select.Root
            value={active}
            onValueChange={value => {
              const step = steps.find(item => item.id === value);
              if (step) {
                onSelect(step.id);
              }
            }}
          >
            <Select.Trigger aria-label={trans({message: 'Jump to step'})} className="min-w-0 max-w-48">
              <Select.Value>{currentStep?.title}</Select.Value>
            </Select.Trigger>
            <Select.Content>
              <Select.Group>
                {steps.map(step => (
                  <Select.Item key={step.id} value={step.id}>
                    {step.title}
                  </Select.Item>
                ))}
              </Select.Group>
            </Select.Content>
          </Select.Root>
        </div>
      </div>

      <nav
        id={id}
        aria-label={ariaLabel}
        data-testid={testId}
        data-slot="creator-steps"
        className="hidden min-w-0 scroll-mt-20 lg:sticky lg:top-4 lg:block lg:self-start lg:border-e lg:border-border/75 lg:pe-5"
      >
        {heading && (
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">{heading}</h2>
            {progressLabel && (
              <span className="text-xs tabular-nums text-muted-foreground">
                {progressLabel}
              </span>
            )}
          </div>
        )}
        <ol className="grid min-w-0 grid-cols-1 gap-0">
          {steps.map((step, index) => {
            const current = active === step.id;
            const done = completed[step.id];
            const previous = index < activeIndex;

            return (
              <li key={step.id} className="relative min-w-0 pb-6 last:pb-0">
                {index < steps.length - 1 && (
                  <Separator
                    orientation="vertical"
                    aria-hidden="true"
                    className={cn(
                      'pointer-events-none absolute start-[15px] top-8 bottom-0 z-0',
                      done ? 'bg-positive/60' : 'bg-border',
                    )}
                  />
                )}
                <Button
                  type="button"
                  variant="ghost"
                  color="default"
                  size="lg"
                  data-creator-step="trigger"
                  data-step-state={current ? 'current' : previous ? 'previous' : 'upcoming'}
                  data-step-complete={done ? 'true' : 'false'}
                  aria-current={current ? 'step' : undefined}
                  aria-controls={targetIds?.[step.id]}
                  aria-description={done ? trans({message: 'Complete'}) : undefined}
                  aria-label={trans({
                    message: ':name, step :index of :total',
                    values: {name: step.title, index: index + 1, total: steps.length},
                  })}
                  onClick={() => onSelect(step.id)}
                  className={cn(
                    'relative z-10 flex h-auto min-h-0 w-full min-w-0 flex-row items-start justify-start gap-3 rounded-card-sm bg-transparent px-0 py-1.5 pe-2 ps-11 text-start text-foreground whitespace-normal transition-colors motion-reduce:transition-none',
                    current
                      ? 'bg-primary/5 hover:bg-primary/10'
                      : 'hover:bg-muted/50',
                  )}
                >
                  <span
                    aria-hidden="true"
                    data-slot="creator-step-indicator"
                    className={cn(
                      'absolute start-0 top-0 z-10 flex size-8 shrink-0 items-center justify-center rounded-full border bg-card text-xs font-semibold tabular-nums',
                      current
                        ? 'border-primary bg-primary text-primary-foreground'
                        : done
                          ? 'border-positive bg-positive text-primary-foreground'
                          : 'border-border text-muted-foreground',
                    )}
                  >
                    {done && !current ? (
                      <CheckIcon className="size-3.5" aria-hidden="true" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      data-slot="creator-step-title"
                      className={cn(
                        'block break-words text-sm leading-5',
                        current
                          ? 'font-semibold text-primary'
                          : done
                            ? 'font-medium text-foreground'
                            : 'font-medium text-muted-foreground',
                      )}
                    >
                      {step.title}
                    </span>
                    <span
                      data-slot="creator-step-description"
                      className="mt-1 block truncate text-xs leading-4 text-muted-foreground"
                    >
                      {step.description}
                    </span>
                  </span>
                </Button>
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
