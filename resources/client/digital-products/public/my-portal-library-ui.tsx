import {purchasePageHref} from './account-purchases-paths';
import {Button, LinkButton} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Progress} from '@shadcn/progress/progress';
import {Tabs} from '@shadcn/tabs/tabs';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {GraduationCapIcon, PlayIcon} from 'lucide-react';
import type {ReactNode} from 'react';
import {Link} from 'react-router';
import type {PortalOrder} from './portal-order-types';

export type PortalCourse = {
  course_id: number;
  title: string;
  cover?: {url: string} | null;
  creator_name?: string | null;
  total_lessons: number;
  percent: number;
  /** Completed published lessons (from API). */
  lessons_done?: number;
  /** @deprecated Prefer lessons_done */
  completed?: number;
  next_lesson_id?: number | null;
  next_lesson_title?: string | null;
  completed_at?: string | null;
  /** Sample layout row — not a real enrollment. */
  is_demo?: boolean;
};

export function courseLessonsDone(course: PortalCourse): number {
  if (typeof course.lessons_done === 'number') {
    return Math.min(course.total_lessons, Math.max(0, course.lessons_done));
  }
  if (typeof course.completed === 'number') {
    return Math.min(course.total_lessons, Math.max(0, course.completed));
  }
  return estimateLessonsDone(course.percent, course.total_lessons);
}

export type CourseFilter = 'all' | 'in_progress' | 'completed';

export function courseHref(
  course: Pick<PortalCourse, 'course_id' | 'next_lesson_id' | 'is_demo'>,
): string {
  if (course.is_demo) {
    return '#portal-courses';
  }
  return course.next_lesson_id
    ? purchasePageHref(`/myportal/courses/${course.course_id}/lessons/${course.next_lesson_id}`)
    : purchasePageHref(`/myportal/courses/${course.course_id}`);
}

export function PortalOrderCourseLink({
  order,
}: {
  order: Pick<PortalOrder, 'course_id' | 'is_demo'>;
}) {
  if (!order.course_id || order.is_demo) return null;

  return (
    <LinkButton
      size="sm"
      variant="link"
      color="primary"
      className="min-h-11 max-w-full justify-start px-0 text-start whitespace-normal"
      to={courseHref({course_id: order.course_id})}
    >
      <Trans message="Open course" />
    </LinkButton>
  );
}

export function isCourseComplete(course: PortalCourse): boolean {
  return course.percent === 100 || !!course.completed_at;
}

/** Approximate completed lessons from progress % until the API exposes a count. */
export function estimateLessonsDone(
  percent: number,
  totalLessons: number,
): number {
  if (totalLessons <= 0 || percent <= 0) {
    return 0;
  }
  return Math.min(
    totalLessons,
    Math.max(0, Math.round((percent / 100) * totalLessons)),
  );
}

export function filterCourses(
  courses: PortalCourse[],
  filter: CourseFilter,
): PortalCourse[] {
  return courses.filter(course => {
    if (filter === 'in_progress') {
      return course.percent > 0 && course.percent < 100 && !course.completed_at;
    }
    if (filter === 'completed') {
      return isCourseComplete(course);
    }
    return true;
  });
}

export function continueCourses(courses: PortalCourse[]): PortalCourse[] {
  return courses
    .filter(course => !isCourseComplete(course) && course.percent > 0)
    .slice(0, 3);
}

export function PortalPageHeader({subtitle}: {subtitle?: ReactNode}) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
        <Trans message="My Portal" />
      </h1>
      <p className="text-sm text-muted-foreground">
        {subtitle ?? (
          <Trans message="Access everything you purchased — courses and downloads." />
        )}
      </p>
    </div>
  );
}

export function PortalCourseFilters({
  value,
  onChange,
  children,
}: {
  value: CourseFilter;
  onChange: (next: CourseFilter) => void;
  children: ReactNode;
}) {
  const {trans} = useTrans();
  return (
    <Tabs.Root
      value={value}
      onValueChange={next => {
        if (next === 'all' || next === 'in_progress' || next === 'completed') {
          onChange(next);
        }
      }}
      className="min-w-0 gap-4"
    >
      <div className="overflow-x-auto border-b border-border">
        <Tabs.List variant="line" className="!h-11 justify-start px-1" aria-label={trans({message: 'Filter purchased courses'})}>
          <Tabs.Tab value="all" className="flex-none focus-visible:outline-offset-[-2px]"><Trans message="All" /></Tabs.Tab>
          <Tabs.Tab value="in_progress" className="flex-none focus-visible:outline-offset-[-2px]"><Trans message="In progress" /></Tabs.Tab>
          <Tabs.Tab value="completed" className="flex-none focus-visible:outline-offset-[-2px]"><Trans message="Completed" /></Tabs.Tab>
        </Tabs.List>
      </div>
      <Tabs.Panel value={value} className="flex min-w-0 flex-col gap-4">
        {children}
      </Tabs.Panel>
    </Tabs.Root>
  );
}

export function PortalContinueStrip({courses}: {courses: PortalCourse[]}) {
  if (!courses.length) {
    return null;
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold tracking-tight">
        <Trans message="Continue learning" />
      </h2>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {courses.map(course => (
          <Card.Root
            key={`continue-${course.course_id}`}
            className="gap-0 overflow-hidden py-0 transition-shadow hover:shadow-sm"
          >
            <div className="flex gap-3 p-3">
              <div className="size-16 shrink-0 overflow-hidden rounded-card-xs bg-muted">
                {course.cover?.url ? (
                  <img
                    src={course.cover.url}
                    alt=""
                    className="size-full object-contain"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center text-muted-foreground">
                    <GraduationCapIcon className="size-5" />
                  </div>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <p className="line-clamp-2 text-sm font-semibold">
                  {course.title}
                </p>
                <Progress.Root value={course.percent}>
                  <Progress.Track className="h-1.5">
                    <Progress.Indicator />
                  </Progress.Track>
                </Progress.Root>
                <LinkButton size="sm" className="w-fit" to={courseHref(course)}>
                  <PlayIcon />
                  <Trans message="Continue" />
                </LinkButton>
              </div>
            </div>
          </Card.Root>
        ))}
      </div>
    </section>
  );
}

export function PortalCourseCard({course}: {course: PortalCourse}) {
  const complete = isCourseComplete(course);
  const inProgress = !complete && course.percent > 0;
  const href = courseHref(course);
  const lessonsDone = courseLessonsDone(course);
  const cta = complete ? (
    <Trans message="Review course" />
  ) : inProgress ? (
    <Trans message="Continue" />
  ) : (
    <Trans message="Start course" />
  );

  return (
    <article className="grid grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-card border border-border bg-card p-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:p-4">
      <div className="relative aspect-video overflow-hidden rounded-card-xs bg-muted sm:row-span-2">
        {course.cover?.url ? (
          <img
            src={course.cover.url}
            alt=""
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
            <GraduationCapIcon className="size-5 sm:size-7" aria-hidden />
          </div>
        )}
      </div>
      <div className="col-span-2 flex min-w-0 flex-col gap-1 sm:col-span-1">
        <h2 className="text-sm leading-snug font-semibold break-words sm:text-base">
          {course.is_demo ? (
            course.title
          ) : (
            <Link
              to={courseHref({course_id: course.course_id})}
              className="hover:underline"
            >
              {course.title}
            </Link>
          )}
        </h2>
        {course.is_demo || course.creator_name ? (
          <p className="text-xs text-muted-foreground">
            {course.is_demo ? (
              <Trans message="Sample course" />
            ) : (
              <Trans message="by :name" values={{name: course.creator_name}} />
            )}
          </p>
        ) : null}
      </div>
      <div className="col-span-2 flex min-w-0 flex-col gap-1.5 sm:col-span-1 sm:col-start-2 sm:row-start-2">
        <span className="text-xs text-muted-foreground tabular-nums">
          {complete ? (
            <Trans message="Completed" />
          ) : (
            <Trans
              message=":done/:total lessons"
              values={{done: lessonsDone, total: course.total_lessons}}
            />
          )}
        </span>
        {inProgress ? (
          <Progress.Root
            value={course.percent}
            aria-label={`${course.title} progress`}
          >
            <Progress.Track className="h-1">
              <Progress.Indicator />
            </Progress.Track>
          </Progress.Root>
        ) : null}
      </div>
      <div className="justify-self-end sm:col-start-3 sm:row-span-2 sm:row-start-1">
        {course.is_demo ? (
          <Button
            size="sm"
            variant="outline"
            className="min-h-11 max-w-32 whitespace-normal sm:min-h-0 sm:max-w-40"
            disabled
          >
            {cta}
          </Button>
        ) : (
          <LinkButton
            size="sm"
            variant={inProgress ? 'default' : 'outline'}
            className="min-h-11 max-w-32 whitespace-normal sm:min-h-0 sm:max-w-40"
            to={href}
          >
            {cta}
          </LinkButton>
        )}
      </div>
    </article>
  );
}

export function PortalCourseGrid({courses}: {courses: PortalCourse[]}) {
  if (!courses.length) {
    return (
      <p className="text-sm text-muted-foreground">
        <Trans message="No courses match this filter." />
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {courses.map(course => (
        <PortalCourseCard key={course.course_id} course={course} />
      ))}
    </div>
  );
}
