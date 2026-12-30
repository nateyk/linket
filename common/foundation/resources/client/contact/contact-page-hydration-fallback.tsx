import {Card} from '@shadcn/card/card';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {Trans} from '@ui/i18n/trans';

export function ContactPageHeading() {
  return (
    <Card.Header>
      <h1 data-slot="card-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">
        <Trans message="Contact us" />
      </h1>
      <Card.Description>
        <Trans message="Please use the form below to send us a message and we'll get back to you as soon as possible." />
      </Card.Description>
    </Card.Header>
  );
}

// Preserve the same public heading and layout while the lazy contact form
// loads. The placeholders are not pretend form controls or focus targets.
export function ContactPageHydrationFallback() {
  return (
    <div className="flex min-h-screen flex-col bg-muted" data-contact-loading>
      <div aria-hidden="true" className="h-16 shrink-0 border-b border-border bg-background" />
      <main className="flex w-full flex-auto items-start justify-center p-6 md:p-10">
        <Card.Root className="w-full max-w-155" aria-busy="true">
          <ContactPageHeading />
          <Card.Content>
            <div aria-hidden="true" className="space-y-4">
              {[1, 2].map(index => (
                <div key={index} className="space-y-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ))}
              <div className="space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-40 w-full" />
              </div>
              <Skeleton className="h-10 w-28" />
            </div>
            <span role="status" className="sr-only">
              <Trans message="Loading contact form…" />
            </span>
          </Card.Content>
        </Card.Root>
      </main>
    </div>
  );
}
