import {Button, LinkButton} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Progress} from '@shadcn/progress/progress';
import {formatMoney as formatPrice} from '@ui/i18n/format-money';
import {Trans} from '@ui/i18n/trans';
import {ArrowRightIcon, GraduationCapIcon, PlayCircleIcon} from 'lucide-react';
import {
  continueCourses,
  courseHref,
  PortalOrderCourseLink,
  type PortalCourse,
} from './my-portal-library-ui';
import type {PortalSection} from './portal-section';

export type PortalOverviewOrder = {
  id: string;
  product_title: string | null;
  product_type?: string | null;
  course_id?: number | null;
  currency: string;
  gross_amount_cents: number;
  paid_at: string | null;
  is_demo?: boolean;
};

export function PortalOverview({
  firstName,
  courses,
  orders,
  purchasesProblem,
  onNavigate,
}: {
  firstName: string;
  courses: PortalCourse[];
  orders: PortalOverviewOrder[];
  purchasesProblem?: 'verification' | 'unavailable';
  onNavigate: (section: PortalSection) => void;
}) {
  const continueList = continueCourses(courses);
  const current = continueList[0];
  const recent = orders.slice(0, 3);
  const shortcuts = [
    {id: 'courses', label: 'My courses'},
    {id: 'downloads', label: 'Downloads'},
    {id: 'audio', label: 'Audio library'},
  ] as const;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <p className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          <Trans message="Welcome back, :name" values={{name: firstName}} />
        </p>
        {!current ? (
          <div className="flex flex-wrap gap-2 pt-2">
            {shortcuts.map(shortcut => (
              <Button
                key={shortcut.id}
                size="sm"
                variant="outline"
                onClick={() => onNavigate(shortcut.id)}
              >
                <Trans message={shortcut.label} />
                <ArrowRightIcon data-icon="inline-end" />
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      {current ? (
        <Card.Root className="gap-0 overflow-hidden py-0 md:grid md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className="relative overflow-hidden bg-muted before:block before:aspect-video">
            {current.cover?.url ? (
              <img
                src={current.cover.url}
                alt=""
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                <GraduationCapIcon className="size-8" aria-hidden="true" />
              </div>
            )}
          </div>
          <Card.Content className="flex min-w-0 flex-col justify-center gap-3 p-5 sm:p-6">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              <Trans message="Continue learning" />
            </p>
            <h2 className="text-lg leading-snug font-semibold text-pretty">
              {current.title}
            </h2>
            <div className="flex flex-col gap-2">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span className="min-w-0 text-pretty">
                  {current.next_lesson_title ? (
                    <Trans
                      message="Up next: :title"
                      values={{title: current.next_lesson_title}}
                    />
                  ) : (
                    <Trans message="Course progress" />
                  )}
                </span>
                <span className="shrink-0 tabular-nums">
                  {current.percent}%
                </span>
              </div>
              <Progress.Root value={current.percent} aria-label={current.title}>
                <Progress.Track className="h-1.5">
                  <Progress.Indicator />
                </Progress.Track>
              </Progress.Root>
            </div>
            <LinkButton className="w-fit" to={courseHref(current)}>
              <PlayCircleIcon data-icon="inline-start" />
              <Trans message="Resume lesson" />
            </LinkButton>
          </Card.Content>
        </Card.Root>
      ) : null}

      {!purchasesProblem ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">
              <Trans message="Recent orders" />
            </h2>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onNavigate('orders')}
            >
              <Trans message="View all" />
              <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </div>
          {recent.length ? (
            <div className="overflow-hidden rounded-card border border-border bg-card">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">
                    <Trans message="Recent orders" />
                  </caption>
                  <thead className="bg-secondary/50 text-left text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">
                        <Trans message="Product" />
                      </th>
                      <th
                        scope="col"
                        className="hidden px-4 py-3 font-medium sm:table-cell"
                      >
                        <Trans message="Date" />
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-right font-medium"
                      >
                        <Trans message="Amount" />
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {recent.map(order => (
                      <tr key={order.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium">
                            {order.product_title || (
                              <Trans message="Purchase" />
                            )}
                          </p>
                          <p className="font-mono text-xs text-muted-foreground">
                            {order.id}
                          </p>
                          <PortalOrderCourseLink order={order} />
                        </td>
                        <td className="hidden px-4 py-3 whitespace-nowrap text-muted-foreground sm:table-cell">
                          {order.paid_at
                            ? new Date(order.paid_at).toLocaleDateString()
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                          {formatPrice(
                            order.gross_amount_cents,
                            order.currency,
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              <Trans message="Orders from your purchases will show up here." />
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
