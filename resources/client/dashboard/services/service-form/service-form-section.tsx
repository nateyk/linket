import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@shadcn/collapsible/collapsible';
import {Popover} from '@shadcn/popover/popover';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {ChevronDownIcon, CircleQuestionMarkIcon, type LucideIcon} from 'lucide-react';
import {useEffect, useState, type ReactNode} from 'react';

export type ServiceFormSectionId =
  | 'basics'
  | 'media'
  | 'packages'
  | 'faq'
  | 'buyer-questions'
  | 'contact';

interface ServiceFormSectionProps {
  id: ServiceFormSectionId;
  title: string;
  description: string;
  icon: LucideIcon;
  isComplete?: boolean;
  count?: number;
  optional?: boolean;
  collapsible?: boolean;
  hasError?: boolean;
  children: ReactNode;
}

/**
 * Service editor section built on the native shadcn Card primitive.
 * Optional settings use Collapsible disclosure and expand automatically on error.
 */
export function ServiceFormSection({
  id,
  title,
  description,
  icon: Icon,
  count,
  optional = false,
  collapsible = false,
  hasError = false,
  children,
}: ServiceFormSectionProps) {
  const {trans} = useTrans();
  const [expanded, setExpanded] = useState(Boolean(count) || hasError);

  useEffect(() => {
    if (hasError) setExpanded(true);
  }, [hasError]);

  if (collapsible) {
    return (
      <Collapsible open={expanded || hasError} onOpenChange={setExpanded}>
        <section
          id={`service-step-${id}`}
          aria-labelledby={`service-step-${id}-heading`}
          className="min-w-0"
        >
          <Card.Root
            size="sm"
            className={cn(
              'gap-0 py-0',
              hasError && 'ring-destructive/60',
            )}
          >
            <CollapsibleTrigger
              className="flex min-h-11 w-full min-w-0 items-center gap-2.5 px-3.5 py-2.5 text-start hover:bg-muted/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              aria-label={title}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <span
                id={`service-step-${id}-heading`}
                role="heading"
                aria-level={2}
                tabIndex={-1}
                className="min-w-0 flex-1 text-sm leading-5 font-semibold"
              >
                {title}
              </span>
              {count !== undefined && count > 0 && (
                <Badge variant="secondary" className="min-w-5 px-1.5">{count}</Badge>
              )}
              <ChevronDownIcon
                aria-hidden="true"
                className={cn(
                  'size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
                  (expanded || hasError) && 'rotate-180',
                )}
              />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Card.Content className="min-w-0 border-t border-border/60 px-3.5 py-3">
                {children}
              </Card.Content>
            </CollapsibleContent>
          </Card.Root>
        </section>
      </Collapsible>
    );
  }

  return (
    <section
      id={`service-step-${id}`}
      aria-labelledby={`service-step-${id}-heading`}
      className="min-w-0"
    >
      <Card.Root
        size="sm"
        className={cn(hasError && 'ring-destructive/60')}
      >
        <Card.Header className="flex flex-row items-center gap-2 border-b border-border/60 [.border-b]:pb-3">
          <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <Card.Title className="min-w-0 flex-1">
            <h2
              id={`service-step-${id}-heading`}
              tabIndex={-1}
              className="min-w-0 truncate text-sm leading-5 font-semibold focus-visible:outline-2 focus-visible:outline-ring"
            >
              {title}
            </h2>
          </Card.Title>
          {optional && (
            <Badge variant="ghost" className="shrink-0">
              {trans({message: 'Optional'})}
            </Badge>
          )}
          {count !== undefined && count > 0 && (
            <Badge variant="secondary" className="min-w-5 shrink-0 px-1.5">
              {count}
            </Badge>
          )}
          <Popover.Root>
            <Popover.Trigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-8 shrink-0 text-muted-foreground"
                />
              }
              aria-label={trans({message: 'About :section', values: {section: title}})}
            >
              <CircleQuestionMarkIcon className="size-4" aria-hidden="true" />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content align="end" className="w-72 max-w-[calc(100vw-2rem)]">
                <Popover.Title className="text-sm">{title}</Popover.Title>
                <Popover.Description>{description}</Popover.Description>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </Card.Header>
        <Card.Content className="min-w-0">{children}</Card.Content>
      </Card.Root>
    </section>
  );
}
