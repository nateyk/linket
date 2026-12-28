import {purchasePageHref} from '@app/digital-products/public/account-purchases-paths';
import {fetchPortalCourseLearn} from '@app/digital-products/public/my-portal-api';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {MyPortalShell} from '@app/digital-products/public/my-portal-shell';
import {Alert} from '@shadcn/alert/alert';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Progress} from '@shadcn/progress/progress';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {
  ArrowLeftIcon,
  CheckIcon,
  GraduationCapIcon,
  PlayIcon,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {Link, useParams} from 'react-router';
import {
  CourseCurriculumList,
  type CurriculumChapter,
} from './course-curriculum-list';

function courseDescriptionText(description: string): string {
  const template = document.createElement('template');
  template.innerHTML = description;
  template.content
    .querySelectorAll('script, style, template')
    .forEach(element => element.remove());

  // Keep paragraph breaks when a storefront description was saved as rich text.
  for (const block of template.content.querySelectorAll(
    'p, div, li, h1, h2, h3, h4, h5, h6, blockquote, br',
  )) {
    block.after(document.createTextNode('\n'));
  }
  return (
    template.content.textContent
      ?.split(/\n+/)
      .map(line => line.trim())
      .filter(Boolean)
      .join('\n\n') ?? ''
  );
}

type CourseData = {
  id: number;
  require_sequential_completion?: boolean;
  next_lesson_id?: number | null;
  unlocked_lesson_ids?: number[];
  instructor?: {name: string; avatar_url?: string | null} | null;
  product: {
    title: string;
    description?: string | null;
    learning_outcomes?: string[] | null;
    cover?: {url: string} | null;
  };
  chapters: CurriculumChapter[];
  progress: {
    total: number;
    completed: number;
    percent: number;
    completed_lesson_ids: number[];
    unlocked_lesson_ids?: number[];
  };
};

export function Component() {
  const {courseId} = useParams();
  const [course, setCourse] = useState<CourseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    setCourse(null);
    setLoading(true);
    setError(undefined);

    void (async () => {
      try {
        const response = await fetchPortalCourseLearn(
          String(courseId),
          controller.signal,
        );
        setCourse(response.data.data);
      } catch {
        if (!controller.signal.aborted) {
          setError('Unable to load this course.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [courseId]);

  if (loading) {
    return (
      <MyPortalShell wide>
        <div className="flex min-h-64 items-center justify-center">
          <Spinner />
        </div>
      </MyPortalShell>
    );
  }

  if (error || !course) {
    return (
      <MyPortalShell wide>
        <Alert.Root variant="warning" fillStyle="subtleFill">
          <Alert.Title>
            <Trans message="Course unavailable" />
          </Alert.Title>
          <Alert.Description>
            {error ?? (
              <Trans message="This course was not found or is not included in your purchases." />
            )}
          </Alert.Description>
        </Alert.Root>
        <Button
          className="w-fit"
          render={<Link to={purchasePageHref("/myportal?section=courses")} />}
        >
          <Trans message="Back to My courses" />
        </Button>
      </MyPortalShell>
    );
  }

  const unlockedLessonIds =
    course.unlocked_lesson_ids ?? course.progress.unlocked_lesson_ids ?? [];
  const continueLessonId =
    course.next_lesson_id ??
    course.chapters
      .flatMap(chapter => chapter.lessons)
      .find(lesson => {
        const unlocked =
          !course.require_sequential_completion ||
          unlockedLessonIds.includes(lesson.id);
        return (
          unlocked && !course.progress.completed_lesson_ids.includes(lesson.id)
        );
      })?.id;
  const continueTo = continueLessonId
    ? purchasePageHref(`/myportal/courses/${course.id}/lessons/${continueLessonId}`)
    : purchasePageHref(`/myportal/courses/${course.id}`);
  const description = courseDescriptionText(course.product.description ?? '');
  const outcomes = [
    ...new Set(
      (course.product.learning_outcomes ?? [])
        .map(outcome => outcome.trim())
        .filter(Boolean),
    ),
  ];
  const isComplete =
    course.progress.percent === 100 ||
    (course.progress.total > 0 &&
      course.progress.completed >= course.progress.total);

  const curriculumPanel = (
    <Card.Root className="gap-0 overflow-hidden py-0 shadow-none">
      <Card.Header className="border-b px-4 py-4">
        <Card.Title>
          <h2 className="text-base font-semibold">
            <Trans message="Course curriculum" />
          </h2>
        </Card.Title>
        <Progress.Root
          value={course.progress.percent}
          aria-label="Course progress"
          className="mt-3"
        >
          <Progress.Label className="text-sm font-medium">
            <Trans message="Your progress" />
          </Progress.Label>
          <Progress.Value className="text-sm text-muted-foreground tabular-nums">
            {(_formattedValue, value) => `${value}%`}
          </Progress.Value>
          <Progress.Track className="h-1.5">
            <Progress.Indicator />
          </Progress.Track>
        </Progress.Root>
        <p className="mt-2 text-xs text-muted-foreground">
          <Trans
            message=":completed of :total completed"
            values={{
              completed: course.progress.completed,
              total: course.progress.total,
            }}
          />
        </p>
      </Card.Header>
      <Card.Content className="p-0">
        <div className="max-h-[480px] overflow-y-auto lg:max-h-[calc(100vh-14rem)]">
          <CourseCurriculumList
            courseId={course.id}
            chapters={course.chapters}
            completedLessonIds={course.progress.completed_lesson_ids}
            unlockedLessonIds={unlockedLessonIds}
            activeLessonId={course.next_lesson_id ?? undefined}
            requireSequential={course.require_sequential_completion}
            courseTitle={course.product.title}
          />
        </div>
      </Card.Content>
    </Card.Root>
  );

  return (
    <MyPortalShell wide>
      <StaticPageTitle>{course.product.title}</StaticPageTitle>
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-4">
          <Link
            to={purchasePageHref("/myportal?section=courses")}
            className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            <Trans message="My courses" />
          </Link>
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
                {course.product.title}
              </h1>
              <p className="text-sm text-muted-foreground">
                <Trans
                  message=":count lessons"
                  values={{count: course.progress.total}}
                />
                {course.instructor?.name ? (
                  <>
                    {' '}
                    ·{' '}
                    <Trans
                      message="by :name"
                      values={{name: course.instructor.name}}
                    />
                  </>
                ) : null}
              </p>
            </div>
            <Button
              className="w-fit shrink-0"
              render={<Link to={continueTo} />}
            >
              <PlayIcon data-icon="inline-start" />
              {isComplete ? (
                <Trans message="Review course" />
              ) : (
                <Trans message="Continue learning" />
              )}
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-8">
          <div className="flex min-w-0 flex-col gap-6">
            <div className="relative aspect-video overflow-hidden rounded-card border border-border bg-muted">
              {course.product.cover?.url ? (
                <img
                  src={course.product.cover.url}
                  alt=""
                  className="size-full object-contain"
                />
              ) : (
                <div className="flex size-full items-center justify-center text-muted-foreground">
                  <GraduationCapIcon className="size-10" aria-hidden="true" />
                </div>
              )}
            </div>

            {description || outcomes.length ? (
              <section className="space-y-6 rounded-card border border-border bg-card p-5 sm:p-7">
                {description ? (
                  <div className="max-w-prose space-y-2">
                    <h2 className="text-lg font-semibold">
                      <Trans message="About this course" />
                    </h2>
                    <p className="text-sm leading-relaxed break-words whitespace-pre-line text-muted-foreground sm:text-base">
                      {description}
                    </p>
                  </div>
                ) : null}
                {outcomes.length ? (
                  <div className="max-w-prose space-y-3">
                    <h2 className="text-lg font-semibold">
                      <Trans message="What you'll learn" />
                    </h2>
                    <ul className="space-y-2">
                      {outcomes.map(outcome => (
                        <li
                          key={outcome}
                          className="flex items-start gap-2.5 text-sm leading-relaxed"
                        >
                          <CheckIcon
                            className="mt-0.5 size-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>{outcome}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            ) : null}

            <div className="lg:hidden">{curriculumPanel}</div>
          </div>

          <div className="hidden lg:block">
            <div className="sticky top-6">{curriculumPanel}</div>
          </div>
        </div>
      </div>
    </MyPortalShell>
  );
}
