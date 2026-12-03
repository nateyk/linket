import {Card} from '@shadcn/card/card';
import type {ComponentType, ReactNode} from 'react';

interface ProductEditorSectionProps {
  id: string;
  title: ReactNode;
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
  description,
  icon: Icon,
  children,
  footer,
  active = true,
  required = false,
}: ProductEditorSectionProps) {
  return (
    <section
      hidden={!active}
      inert={!active}
      role="region"
      aria-labelledby={id}
      data-slot="product-editor-section"
      className="min-w-0"
    >
      <Card.Root size="sm">
        <Card.Header className="border-b border-border/60 [.border-b]:pb-3">
          <Card.Title>
            <h2
              id={id}
              tabIndex={-1}
              className="flex min-w-0 scroll-mt-24 items-center gap-2 text-sm font-semibold leading-5 text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              {Icon && (
                <Icon
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 truncate">{title}</span>
              {required && (
                <span aria-hidden="true" className="shrink-0 text-destructive">
                  *
                </span>
              )}
            </h2>
          </Card.Title>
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
