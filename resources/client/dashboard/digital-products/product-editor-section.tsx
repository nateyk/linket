import {Card} from '@shadcn/card/card';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import type {ComponentType, ReactNode} from 'react';

interface ProductEditorSectionProps {
  id: string;
  title: ReactNode;
  sectionId?: string;
  optional?: boolean;
  hasError?: boolean;
  headerAction?: ReactNode;
  description?: ReactNode;
  icon?: ComponentType<{className?: string}>;
  children: ReactNode;
  footer?: ReactNode;
  active?: boolean;
  /** Renders the same red required marker as ProductFormField. */
  required?: boolean;
}

/** Shared two-column workspace for non-course product editors. */
export function ProductEditorTwoColumnLayout({
  testId,
  primary,
  secondary,
}: {
  testId: string;
  primary: ReactNode;
  secondary: ReactNode;
}) {
  return (
    <div
      data-testid={testId}
      className="grid min-w-0 items-start gap-3.5 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,1fr)] lg:gap-5"
    >
      <div className="flex min-w-0 flex-col gap-3.5">{primary}</div>
      <div className="flex min-w-0 flex-col gap-3.5 lg:sticky lg:top-4">
        {secondary}
      </div>
    </div>
  );
}

/** Shared dashboard editor section built on the native shadcn Card primitive. */
export function ProductEditorSection({
  id,
  title,
  sectionId,
  optional = false,
  hasError = false,
  headerAction,
  description,
  icon: Icon,
  children,
  footer,
  active = true,
  required = false,
}: ProductEditorSectionProps) {
  return (
    <section
      id={sectionId}
      hidden={!active}
      inert={!active}
      role="region"
      aria-labelledby={id}
      aria-describedby={optional ? `${id}-optional` : undefined}
      data-slot="product-editor-section"
      className="min-w-0"
    >
      <Card.Root
        size="sm"
        className={cn(
          'data-[size=sm]:gap-3',
          hasError && 'ring-destructive/60',
        )}
      >
        <Card.Header>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <Card.Title className="min-w-0 flex-1">
              <h2
                id={id}
                tabIndex={-1}
                className="flex min-w-0 scroll-mt-24 items-center gap-2 text-sm leading-5 font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {Icon && (
                  <Icon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                )}
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {title}
                </span>
                {required && (
                  <span
                    aria-hidden="true"
                    className="shrink-0 text-destructive"
                  >
                    *
                  </span>
                )}
              </h2>
            </Card.Title>
            {optional && (
              <span
                id={`${id}-optional`}
                className="shrink-0 text-xs text-muted-foreground"
              >
                <Trans message="Optional" />
              </span>
            )}
            {headerAction && (
              <div className="flex shrink-0 items-center gap-1">
                {headerAction}
              </div>
            )}
          </div>
          {description && <Card.Description>{description}</Card.Description>}
        </Card.Header>
        <Card.Content className="min-w-0">{children}</Card.Content>
        {footer && (
          <Card.Footer className="border-t border-border/60 [.border-t]:pt-3">
            {footer}
          </Card.Footer>
        )}
      </Card.Root>
    </section>
  );
}
