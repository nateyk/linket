import {purchasePageHref} from '@app/digital-products/public/account-purchases-paths';
import {stripLessonHtmlToText} from '@app/dashboard/courses/lesson-dirty';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {MyPortalShell} from '@app/digital-products/public/my-portal-shell';
import {Alert} from '@shadcn/alert/alert';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Field} from '@shadcn/forms/field';
import {
  RadioGroup,
  RadioGroupItem,
} from '@shadcn/forms/radio-group/radio-group';
import {Progress} from '@shadcn/progress/progress';
import {
  ScrollArea,
  ScrollAreaScrollBar,
  ScrollAreaViewport,
} from '@shadcn/scroll-area/scroll-area';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@shadcn/sheet/sheet';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {Spinner} from '@shadcn/spinner/spinner';
import {Tabs} from '@shadcn/tabs/tabs';
import {Trans} from '@ui/i18n/trans';
import {FormattedBytes} from '@ui/i18n/formatted-bytes';
import {
  completePortalLesson,
  fetchPortalCourseLearn,
  fetchPortalLesson,
} from '@app/digital-products/public/my-portal-api';
import {apiClient} from '@common/http/query-client';
import {isAxiosError} from 'axios';
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleCheckBigIcon,
  CircleXIcon,
  DownloadIcon,
  FileTextIcon,
  ListIcon,
  LockIcon,
} from 'lucide-react';
import {Fragment, useCallback, useEffect, useState} from 'react';
import {Link, useParams, useNavigate} from 'react-router';
import {CourseCurriculumList} from './course-curriculum-list';
import {demoteLessonHeadings} from './demote-lesson-headings';
import {LessonVideo} from './lesson-video';
import {cn} from '@ui/utils/cn';

type LessonData = {
  id: number;
  chapter_id: number;
  course_id: number;
  title: string;
  content?: string | null;
  summary?: string | null;
  video_type?: string | null;
  video_url?: string | null;
  video?: {url: string} | null;
  status: string;
  content_type?: 'video' | 'readable';
  resources: {
    id: number;
    display_name: string;
    // Returned by LessonResourceFileResource; the player used to drop
    // them and render the display name alone. No API change.
    size?: number | null;
    mime?: string | null;
    created_at?: string | null;
    file: {
      id: number;
      name: string;
      extension?: string | null;
      file_size?: number | null;
      mime?: string | null;
    } | null;
  }[];
};

type QuizQuestion = {
  id: number;
  type: string;
  question_text: string;
  options: string[] | null;
  sort_order: number;
};

type QuizData = {
  id: number;
  require_pass_to_progress: boolean;
  passing_score: number;
  questions: QuizQuestion[];
};

type QuizAttempt = {
  id: number;
  score: number;
  passed: boolean;
  answers: Record<string, string> | null;
  created_at: string;
};

type QuizAttemptResult = {
  id: number;
  score: number;
  passed: boolean;
  correct: number;
  total: number;
  details: Array<{
    question_id: number;
    given: string | null;
    correct_answer: string;
    is_correct: boolean;
  }>;
};

function answerLabel(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return 'No answer';
  }
  if (value === 'true' || value === 'false') {
    return value === 'true' ? 'True' : 'False';
  }
  return value;
}

export function Component() {
  const {courseId, lessonId} = useParams();
  const navigate = useNavigate();
  const [lesson, setLesson] = useState<LessonData | null>(null);
  const [course, setCourse] = useState<any>(null);
  const [trial, setTrial] = useState(false);
  const [error, setError] = useState<string>();
  const [completing, setCompleting] = useState(false);
  const [progressError, setProgressError] = useState<string>();
  const [activeTab, setActiveTab] = useState('overview');

  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [, setQuizLoading] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<QuizAttemptResult | null>(null);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [attemptsLoading, setAttemptsLoading] = useState(false);
  const [curriculumOpen, setCurriculumOpen] = useState(false);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      // Lesson and course load in parallel: the sequential fetch was
      // half of the "This is the last lesson." flicker window. Both
      // requests fire up front, but the lesson still renders as soon
      // as it arrives — only the derived next/prev values wait for
      // the course (courseLoadedForLesson below).
      const courseRequest = fetchPortalCourseLearn(String(courseId), signal);
      // If the lesson fails or is locked we bail out before awaiting
      // the course; keep its rejection handled so it never surfaces
      // as an unhandled rejection.
      courseRequest.catch(() => {});
      let lessonResponse;
      try {
        lessonResponse = await fetchPortalLesson(
          String(courseId),
          String(lessonId),
          signal,
        );
      } catch (reason) {
        if (isAxiosError(reason) && reason.response?.status === 403) {
          setTrial(true);
          return;
        }
        throw reason;
      }
      setLesson(lessonResponse.data.data);

      const courseResponse = await courseRequest;
      setCourse(courseResponse.data.data);
    },
    [courseId, lessonId],
  );

  const retryLoad = useCallback(() => {
    setError(undefined);
    const controller = new AbortController();
    void load(controller.signal).catch(reason => {
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setError('Unable to load this lesson.');
      }
    });
  }, [load]);

  const loadAttempts = useCallback(async (quizId: number) => {
    setAttemptsLoading(true);
    try {
      const response = await apiClient.get(
        `/api/v1/quizzes/${quizId}/attempts`,
      );
      setAttempts(response.data.data ?? []);
    } catch {
      setAttempts([]);
    } finally {
      setAttemptsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    // Keep prior lesson/course mounted while switching so the shell does not flash.
    setTrial(false);
    setError(undefined);
    setProgressError(undefined);
    void load(controller.signal).catch(reason => {
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setError('Unable to load this lesson.');
      }
    });
    return () => controller.abort();
  }, [load]);

  // A new lesson always opens on its overview.
  useEffect(() => {
    setActiveTab('overview');
  }, [lessonId]);

  // The curriculum drawer must not survive a lesson change, whether by
  // row, Prev/Next, or Mark-complete auto-navigate.
  useEffect(() => {
    setCurriculumOpen(false);
  }, [lessonId]);

  // Fetch the quiz (if any) for the current lesson.
  useEffect(() => {
    if (!lesson?.id) return;
    const controller = new AbortController();
    setQuiz(null);
    setAnswers({});
    setResult(null);
    setProgressError(undefined);
    setQuizLoading(true);
    apiClient
      .get(`/api/v1/course-lessons/${lesson.id}/quiz`, {
        signal: controller.signal,
      })
      .then(response => setQuiz(response.data.data ?? null))
      .catch(reason => {
        if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
          setQuiz(null);
        }
      })
      .finally(() => setQuizLoading(false));
    return () => controller.abort();
  }, [lesson?.id]);

  // Load attempt history once we know the quiz id.
  useEffect(() => {
    if (!quiz?.id) {
      setAttempts([]);
      return;
    }
    void loadAttempts(quiz.id);
  }, [quiz?.id, loadAttempts]);

  const complete = async () => {
    setCompleting(true);
    setProgressError(undefined);
    try {
      await completePortalLesson(String(courseId), String(lessonId));
      // Navigate from the course that belongs to *this* lesson. The
      // course still mounted may be the previous lesson's while a
      // switch is in flight — navigating from its list would send the
      // learner to the wrong lesson (an index of -1 resolves to the
      // first lesson). Re-derive from a fresh fetch when the mounted
      // course is not this lesson's; if that fails, fall back to the
      // course page rather than a stale guess.
      let targetCourse = course;
      if (
        !targetCourse ||
        targetCourse.id !== Number(courseId) ||
        lesson?.id !== Number(lessonId)
      ) {
        try {
          const fresh = await fetchPortalCourseLearn(String(courseId));
          targetCourse = fresh.data.data;
          setCourse(targetCourse);
        } catch {
          targetCourse = null;
        }
      }
      if (targetCourse) {
        const flat = targetCourse.chapters.flatMap((ch: any) => ch.lessons);
        const idx = flat.findIndex((l: any) => l.id === Number(lessonId));
        const next = flat[idx + 1];
        if (next) navigate(purchasePageHref(`/myportal/courses/${courseId}/lessons/${next.id}`));
        else navigate(purchasePageHref(`/myportal/courses/${courseId}`));
      } else {
        navigate(purchasePageHref(`/myportal/courses/${courseId}`));
      }
    } catch (reason) {
      if (isAxiosError(reason) && reason.response?.status === 422) {
        setProgressError(
          reason.response?.data?.message ??
            'Pass the quiz before completing this lesson.',
        );
      } else {
        setProgressError('Unable to update lesson progress.');
      }
    } finally {
      setCompleting(false);
    }
  };

  const setAnswer = (questionId: number, value: string) => {
    setAnswers(prev => ({...prev, [String(questionId)]: value}));
  };

  const submitQuiz = async () => {
    if (!quiz) return;
    setSubmitting(true);
    setProgressError(undefined);
    try {
      const response = await apiClient.post(
        `/api/v1/quizzes/${quiz.id}/attempts`,
        {answers},
      );
      setResult(response.data.data);
      await loadAttempts(quiz.id);
    } catch {
      setProgressError('Unable to submit your quiz. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const retakeQuiz = () => {
    setAnswers({});
    setResult(null);
    setProgressError(undefined);
  };

  const showOverview = useCallback(() => {
    setActiveTab('overview');
    document
      .getElementById('lesson-overview')
      ?.scrollIntoView({block: 'nearest'});
  }, []);

  if (trial) {
    return (
      <MyPortalShell wide>
        <Alert.Root variant="warning" fillStyle="subtleFill">
          <LockIcon className="size-8 text-muted-foreground" />
          <Alert.Title>
            <Trans message="Lesson locked" />
          </Alert.Title>
          <Alert.Description>
            <Trans message="This lesson is locked. Complete previous lessons to unlock." />
          </Alert.Description>
        </Alert.Root>
        <Button
          className="w-fit"
          render={<Link to={purchasePageHref(`/myportal/courses/${courseId}`)} />}
        >
          <Trans message="Back to course" />
        </Button>
      </MyPortalShell>
    );
  }

  if (error) {
    return (
      <MyPortalShell wide>
        <Alert.Root variant="warning" fillStyle="subtleFill">
          <Alert.Title>
            <Trans message="Lesson unavailable" />
          </Alert.Title>
          <Alert.Description>{error}</Alert.Description>
        </Alert.Root>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            className="w-fit"
            render={<Link to={purchasePageHref(`/myportal/courses/${courseId}`)} />}
          >
            <Trans message="Back to course" />
          </Button>
          <Button variant="outline" className="w-fit" onClick={retryLoad}>
            <Trans message="Try again" />
          </Button>
          <Button
            variant="outline"
            className="w-fit"
            render={<Link to={purchasePageHref("/myportal")} />}
          >
            <Trans message="Back to My Portal" />
          </Button>
        </div>
      </MyPortalShell>
    );
  }

  if (!lesson && !error && !trial) {
    return (
      <MyPortalShell wide>
        <div className="flex min-h-64 items-center justify-center">
          <Spinner />
        </div>
      </MyPortalShell>
    );
  }

  if (!lesson) {
    return (
      <MyPortalShell wide>
        <Alert.Root variant="warning" fillStyle="subtleFill">
          <Alert.Title>
            <Trans message="Lesson unavailable" />
          </Alert.Title>
          <Alert.Description>
            {error ?? <Trans message="This lesson could not be loaded." />}
          </Alert.Description>
        </Alert.Root>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            className="w-fit"
            render={<Link to={purchasePageHref(`/myportal/courses/${courseId}`)} />}
          >
            <Trans message="Back to course" />
          </Button>
          <Button variant="outline" className="w-fit" onClick={retryLoad}>
            <Trans message="Try again" />
          </Button>
          <Button
            variant="outline"
            className="w-fit"
            render={<Link to={purchasePageHref("/myportal")} />}
          >
            <Trans message="Back to My Portal" />
          </Button>
        </div>
      </MyPortalShell>
    );
  }

  const quizSection = quiz ? (
    <LessonQuiz
      quiz={quiz}
      answers={answers}
      onAnswer={setAnswer}
      onSubmit={() => void submitQuiz()}
      submitting={submitting}
      result={result}
      onRetake={retakeQuiz}
      attempts={attempts}
      attemptsLoading={attemptsLoading}
    />
  ) : null;

  const unlockedLessonIds: number[] =
    course?.unlocked_lesson_ids ?? course?.progress?.unlocked_lesson_ids ?? [];
  const completedLessonIds: number[] =
    course?.progress?.completed_lesson_ids ?? [];
  const progressPercent: number = course?.progress?.percent ?? 0;

  const courseTitle: string | null = course?.product?.title ?? null;
  const lessonPageTitle = courseTitle
    ? `${lesson.title} – ${courseTitle}`
    : lesson.title;
  const progressCompleted = course?.progress?.completed ?? 0;
  const progressTotal = course?.progress?.total ?? 0;

  const flatLessons = course
    ? course.chapters.flatMap((ch: any) =>
        (ch.lessons ?? []).map((l: any) => ({...l, chapterTitle: ch.title})),
      )
    : [];
  const lessonIndex = flatLessons.findIndex(
    (l: any) => l.id === Number(lessonId),
  );
  const chapterTitle = flatLessons[lessonIndex]?.chapterTitle ?? null;
  const isLessonComplete = completedLessonIds.includes(Number(lessonId));
  const isStaleLesson = lesson.id !== Number(lessonId);
  // Next/prev are only trustworthy once the course for *this* lesson
  // has loaded. Until then they are unknown, not "none": rendering
  // "This is the last lesson." from a null course (or a stale course
  // from the previous lesson) is the flicker. `isStaleLesson` alone
  // is not enough — the course must also be this lesson's course.
  const courseLoadedForLesson =
    course !== null && !isStaleLesson && course.id === Number(courseId);
  const prevLesson =
    courseLoadedForLesson && lessonIndex > 0
      ? flatLessons[lessonIndex - 1]
      : null;
  const nextLesson =
    courseLoadedForLesson &&
    lessonIndex >= 0 &&
    lessonIndex < flatLessons.length - 1
      ? flatLessons[lessonIndex + 1]
      : null;

  const informativeChapter =
    chapterTitle &&
    !/^course curriculum$/i.test(chapterTitle) &&
    (!courseTitle ||
      chapterTitle.trim().toLowerCase() !== courseTitle.trim().toLowerCase())
      ? chapterTitle
      : null;

  const lessonPositionLabel =
    lessonIndex >= 0 && flatLessons.length > 0 ? (
      <Trans
        message="Lesson :current of :total"
        values={{current: lessonIndex + 1, total: flatLessons.length}}
      />
    ) : null;

  const courseProgress = course ? (
    <div className="flex flex-col gap-2 px-4 pb-4">
      <Progress.Root value={progressPercent} aria-label="Course progress">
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
      <p className="text-xs text-muted-foreground">
        <Trans
          message=":completed of :total completed"
          values={{completed: progressCompleted, total: progressTotal}}
        />
      </p>
    </div>
  ) : null;

  // One name per surface: the sheet has its own "Course curriculum"
  // title, so the card header is dropped inside the sheet; on desktop
  // the card header names the panel. The sheet variant also closes
  // the drawer when a row is opened.
  const renderCurriculumCard = (inSheet: boolean) =>
    course ? (
      <Card.Root
        size="sm"
        className={cn('gap-0 overflow-hidden py-0', inSheet && 'pt-4')}
      >
        {inSheet ? null : (
          <Card.Header className="px-4 py-4">
            <Card.Title>
              <h2 className="text-base font-semibold">
                <Trans message="Course curriculum" />
              </h2>
            </Card.Title>
          </Card.Header>
        )}
        {courseProgress}
        <Card.Content className="border-t border-border p-0">
          <ScrollArea className="max-h-[60dvh] lg:max-h-[calc(100dvh-16rem)]">
            <ScrollAreaViewport>
              <CourseCurriculumList
                courseId={Number(courseId)}
                chapters={course.chapters ?? []}
                completedLessonIds={completedLessonIds}
                unlockedLessonIds={unlockedLessonIds}
                activeLessonId={Number(lessonId)}
                requireSequential={course.require_sequential_completion}
                courseTitle={courseTitle}
                onLessonNavigate={
                  inSheet ? () => setCurriculumOpen(false) : undefined
                }
              />
            </ScrollAreaViewport>
            <ScrollAreaScrollBar orientation="vertical" />
          </ScrollArea>
        </Card.Content>
      </Card.Root>
    ) : null;

  const renderCurriculumAside = (inSheet: boolean) =>
    course ? (
      <aside
        className="min-w-0"
        aria-label={inSheet ? undefined : 'Course curriculum'}
      >
        {renderCurriculumCard(inSheet)}
      </aside>
    ) : null;

  // The Resources tab is hidden at 0, so this only renders with rows.
  // Rows degrade gracefully: a missing extension, size or date simply
  // leaves that part out — "undefined" is never rendered.
  const resourcesList =
    lesson.resources.length > 0 ? (
      <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-card">
        {lesson.resources.map(r => {
          const extension = r.file?.extension ?? null;
          const size = r.file?.file_size ?? r.size ?? null;
          const meta: React.ReactNode[] = [];
          if (extension) meta.push(extension.toUpperCase());
          if (size != null)
            meta.push(<FormattedBytes key="size" bytes={size} />);
          if (r.created_at)
            meta.push(new Date(r.created_at).toLocaleDateString());
          return (
            <li
              key={r.id}
              className="flex items-center gap-2.5 px-3 py-2 sm:px-4"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-button bg-muted">
                <FileTextIcon className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-snug font-medium break-words">
                  {r.display_name}
                </p>
                {meta.length > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {meta.map((part, index) => (
                      <Fragment key={index}>
                        {index > 0 ? ' · ' : null}
                        {part}
                      </Fragment>
                    ))}
                  </p>
                ) : null}
              </div>
              <Button
                size="icon"
                variant="ghost"
                className="size-11 shrink-0"
                aria-label={`Download ${r.display_name}`}
                render={
                  <a
                    href={`/api/v1/course-lesson-resources/${r.id}/download`}
                  />
                }
              >
                <DownloadIcon />
              </Button>
            </li>
          );
        })}
      </ul>
    ) : null;

  const overviewHtml =
    lesson.content_type === 'video' ? lesson.summary : lesson.content;
  const hasOverview =
    lesson.content_type !== 'video' ||
    Boolean(
      overviewHtml &&
      (stripLessonHtmlToText(overviewHtml) ||
        /<(?:img|table|hr)\b/i.test(overviewHtml)),
    );
  const firstLessonTab = hasOverview
    ? 'overview'
    : lesson.resources.length
      ? 'resources'
      : 'quiz';
  const overviewBody =
    hasOverview && overviewHtml ? (
      <Card.Root className="min-w-0 gap-0 py-4 sm:py-6">
        <Card.Content className="min-w-0 px-4 sm:px-6">
          <article
            className="mx-auto prose w-full max-w-prose overflow-x-auto text-base leading-relaxed break-words text-foreground dark:prose-invert prose-headings:font-semibold prose-headings:text-foreground prose-h2:text-xl prose-h3:text-lg prose-p:text-foreground prose-a:text-primary prose-strong:text-foreground prose-li:text-foreground"
            dangerouslySetInnerHTML={{
              __html: demoteLessonHeadings(overviewHtml),
            }}
          />
        </Card.Content>
      </Card.Root>
    ) : (
      <p className="text-sm text-muted-foreground">
        <Trans message="Reading content is unavailable." />
      </p>
    );

  const lessonActions = (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:shrink-0">
      <Button
        variant="outline"
        size="icon"
        className="size-11 sm:size-9"
        disabled={!prevLesson || completing}
        aria-label="Previous lesson"
        onClick={() => {
          if (prevLesson) {
            navigate(purchasePageHref(`/myportal/courses/${courseId}/lessons/${prevLesson.id}`));
          }
        }}
      >
        <ChevronLeftIcon />
      </Button>
      <Button
        variant={isLessonComplete ? 'outline' : 'default'}
        className="min-h-11 min-w-0 whitespace-normal sm:min-h-9"
        disabled={completing || isStaleLesson || !courseLoadedForLesson}
        onClick={() => void complete()}
      >
        {completing ? <Spinner /> : <CheckIcon data-icon="inline-start" />}
        {isLessonComplete ? (
          <Trans message="Completed" />
        ) : (
          <Trans message="Mark complete" />
        )}
      </Button>
      <Button
        variant="outline"
        size="icon"
        className="size-11 sm:size-9"
        disabled={!nextLesson || completing}
        aria-label="Next lesson"
        onClick={() => {
          if (nextLesson) {
            navigate(purchasePageHref(`/myportal/courses/${courseId}/lessons/${nextLesson.id}`));
          }
        }}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  );

  const lessonNavigation = (
    <>
      <Card.Root
        size="sm"
        className="gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4"
      >
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">
            <Trans message="Up next" />
          </p>
          {courseLoadedForLesson ? (
            <p className="text-sm font-medium break-words">
              {nextLesson ? (
                nextLesson.title
              ) : (
                <Trans message="This is the last lesson." />
              )}
            </p>
          ) : (
            <Skeleton className="h-5 w-40" aria-hidden="true" />
          )}
        </div>
        {lessonActions}
      </Card.Root>
      {progressError ? (
        <Alert.Root variant="warning" fillStyle="subtleFill">
          <Alert.Description><Trans message={progressError} /></Alert.Description>
        </Alert.Root>
      ) : null}
    </>
  );

  return (
    <MyPortalShell wide>
      <StaticPageTitle>{lessonPageTitle}</StaticPageTitle>
      <div className="flex flex-col gap-3 py-3 sm:gap-5 sm:py-6">
        <header className="flex items-center gap-2 border-b border-border pb-2 sm:gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="size-11 shrink-0"
            render={<Link to={purchasePageHref("/myportal?section=courses")} />}
            aria-label="My courses"
          >
            <ArrowLeftIcon aria-hidden="true" />
          </Button>
          <div className="min-w-0 flex-1">
            <Link
              to={purchasePageHref(`/myportal/courses/${courseId}`)}
              className="line-clamp-2 text-xs leading-snug font-medium text-muted-foreground hover:text-foreground hover:underline sm:text-sm"
            >
              {courseTitle ?? <Trans message="Course" />}
            </Link>
          </div>
          {course ? (
            <Sheet open={curriculumOpen} onOpenChange={setCurriculumOpen}>
              <SheetTrigger
                render={
                  <Button
                    size="sm"
                    variant="ghost"
                    className="min-h-11 shrink-0 px-2 lg:hidden"
                  />
                }
              >
                <ListIcon data-icon="inline-start" />
                <Trans message="Curriculum" />
              </SheetTrigger>
              <SheetContent
                side="right"
                showCloseButton
                className="w-full max-w-md overflow-y-auto p-4 sm:max-w-md"
              >
                <SheetHeader className="mb-4 p-0">
                  <SheetTitle>
                    <Trans message="Course curriculum" />
                  </SheetTitle>
                </SheetHeader>
                {renderCurriculumAside(true)}
              </SheetContent>
            </Sheet>
          ) : null}
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-5">
          <div
            className={cn(
              'flex min-w-0 flex-col gap-4 motion-safe:transition-opacity motion-safe:duration-150 sm:gap-6',
              isStaleLesson && 'opacity-60',
            )}
          >
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-medium text-muted-foreground">
                  {informativeChapter ? (
                    <>
                      {informativeChapter}
                      {lessonPositionLabel ? ' · ' : null}
                      {lessonPositionLabel}
                    </>
                  ) : (
                    lessonPositionLabel
                  )}
                </p>
                <Badge variant="outline">
                  {lesson.content_type === 'video' ? (
                    <Trans message="Video" />
                  ) : (
                    <Trans message="Reading" />
                  )}
                </Badge>
                {isLessonComplete ? (
                  <Badge variant="positive">
                    <Trans message="Completed" />
                  </Badge>
                ) : null}
              </div>
              <h1 className="text-xl leading-snug font-semibold tracking-tight text-pretty sm:text-3xl">
                {lesson.title}
              </h1>
            </div>

            {lesson.content_type === 'video' ? (
              <LessonVideo
                title={lesson.title}
                videoUrl={lesson.video_url}
                fileUrl={lesson.video?.url}
                posterUrl={course?.product?.cover?.url ?? null}
                onShowOverview={hasOverview ? showOverview : undefined}
              />
            ) : null}

            {lesson.content_type === 'video' ? lessonNavigation : null}

            {lesson.resources.length > 0 || quiz ? (
              <Tabs.Root
                value={
                  activeTab === 'overview' && !hasOverview
                    ? firstLessonTab
                    : activeTab
                }
                onValueChange={setActiveTab}
                className="w-full gap-4"
              >
                <Tabs.List
                  variant="line"
                  className="h-11! max-w-full justify-start overflow-x-auto"
                >
                  {hasOverview ? (
                    <Tabs.Tab value="overview">
                      <Trans message="Overview" />
                    </Tabs.Tab>
                  ) : null}
                  {lesson.resources.length > 0 ? (
                    <Tabs.Tab value="resources">
                      <Trans
                        message="Resources (:count)"
                        values={{count: lesson.resources.length}}
                      />
                    </Tabs.Tab>
                  ) : null}
                  {quiz ? (
                    <Tabs.Tab value="quiz">
                      <Trans message="Quiz" />
                      {quiz.require_pass_to_progress ? (
                        <Badge variant="outline">
                          <Trans message="Required" />
                        </Badge>
                      ) : null}
                    </Tabs.Tab>
                  ) : null}
                </Tabs.List>
                {hasOverview ? (
                  <Tabs.Panel value="overview" id="lesson-overview">
                    {overviewBody}
                  </Tabs.Panel>
                ) : null}
                {lesson.resources.length > 0 ? (
                  <Tabs.Panel value="resources">{resourcesList}</Tabs.Panel>
                ) : null}
                {quiz ? (
                  <Tabs.Panel value="quiz">{quizSection}</Tabs.Panel>
                ) : null}
              </Tabs.Root>
            ) : hasOverview ? (
              <section id="lesson-overview">{overviewBody}</section>
            ) : null}

            {lesson.content_type !== 'video' ? lessonNavigation : null}
          </div>

          <div className="hidden lg:block">
            <div className="sticky top-20 self-start">
              {renderCurriculumAside(false)}
            </div>
          </div>
        </div>
      </div>
    </MyPortalShell>
  );
}

function LessonQuiz({
  quiz,
  answers,
  onAnswer,
  onSubmit,
  submitting,
  result,
  onRetake,
  attempts,
  attemptsLoading,
}: {
  quiz: QuizData;
  answers: Record<string, string>;
  onAnswer: (questionId: number, value: string) => void;
  onSubmit: () => void;
  submitting: boolean;
  result: QuizAttemptResult | null;
  onRetake: () => void;
  attempts: QuizAttempt[];
  attemptsLoading: boolean;
}) {
  const allAnswered = quiz.questions.every(question => {
    const value = answers[String(question.id)];
    return value !== undefined && value !== '';
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">
          <Trans
            message="Passing score: :score%"
            values={{score: quiz.passing_score}}
          />
        </Badge>
        <Badge variant={quiz.require_pass_to_progress ? 'default' : 'outline'}>
          {quiz.require_pass_to_progress ? (
            <Trans message="Required to progress" />
          ) : (
            <Trans message="Optional" />
          )}
        </Badge>
      </div>

      {result ? (
        <Card.Root>
          <Card.Header className="p-4">
            <Card.Title className="flex items-center gap-2 text-sm">
              <Trans message="Quiz result" />
              <Badge variant={result.passed ? 'positive' : 'destructive'}>
                {result.passed ? (
                  <Trans message="Passed" />
                ) : (
                  <Trans message="Not passed" />
                )}
              </Badge>
            </Card.Title>
            <Card.Description>
              <Trans
                message="You scored :score% (:correct of :total correct)."
                values={{
                  score: result.score,
                  correct: result.correct,
                  total: result.total,
                }}
              />
            </Card.Description>
          </Card.Header>
          <Card.Content className="flex flex-col gap-2 p-4 pt-0">
            {result.details.map(detail => {
              const question = quiz.questions.find(
                q => q.id === detail.question_id,
              );
              return (
                <div
                  key={detail.question_id}
                  className="flex flex-col gap-2 rounded-card border p-3 text-sm"
                >
                  <p className="font-medium">{question?.question_text}</p>
                  <p
                    className={
                      detail.is_correct
                        ? 'flex items-center gap-2 text-positive'
                        : 'flex items-center gap-2 text-destructive'
                    }
                  >
                    {detail.is_correct ? (
                      <CircleCheckBigIcon className="size-4" />
                    ) : (
                      <CircleXIcon className="size-4" />
                    )}
                    <Trans
                      message="Your answer: :answer"
                      values={{answer: answerLabel(detail.given)}}
                    />
                  </p>
                  {!detail.is_correct && (
                    <p className="text-muted-foreground">
                      <Trans
                        message="Correct answer: :answer"
                        values={{answer: answerLabel(detail.correct_answer)}}
                      />
                    </p>
                  )}
                </div>
              );
            })}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={onRetake}
            >
              <Trans message="Retake quiz" />
            </Button>
          </Card.Content>
        </Card.Root>
      ) : (
        <>
          <div className="divide-y divide-border rounded-card border border-border bg-card">
            {quiz.questions.map((question, index) => (
              <section
                key={question.id}
                className="flex flex-col gap-2 p-3 sm:p-4"
              >
                <p className="text-xs text-muted-foreground">
                  <Trans
                    message="Question :number"
                    values={{number: index + 1}}
                  />
                </p>
                <h3
                  id={`quiz-question-${question.id}`}
                  className="text-sm font-medium text-pretty"
                >
                  {question.question_text}
                </h3>
                <Field.Root>
                  {question.type === 'multiple_choice' && question.options ? (
                    <RadioGroup
                      aria-labelledby={`quiz-question-${question.id}`}
                      value={answers[String(question.id)] ?? ''}
                      onValueChange={value =>
                        onAnswer(question.id, String(value))
                      }
                    >
                      {question.options.map(option => (
                        <Field.Item key={option}>
                          <Field.Label className="min-h-11 cursor-pointer">
                            <RadioGroupItem value={option} />
                            <Field.Title>{option}</Field.Title>
                          </Field.Label>
                        </Field.Item>
                      ))}
                    </RadioGroup>
                  ) : (
                    <RadioGroup
                      aria-labelledby={`quiz-question-${question.id}`}
                      value={answers[String(question.id)] ?? ''}
                      onValueChange={value =>
                        onAnswer(question.id, String(value))
                      }
                    >
                      {['true', 'false'].map(value => (
                        <Field.Item key={value}>
                          <Field.Label className="min-h-11 cursor-pointer">
                            <RadioGroupItem value={value} />
                            <Field.Title>
                              {value === 'true' ? (
                                <Trans message="True" />
                              ) : (
                                <Trans message="False" />
                              )}
                            </Field.Title>
                          </Field.Label>
                        </Field.Item>
                      ))}
                    </RadioGroup>
                  )}
                </Field.Root>
              </section>
            ))}
          </div>
          <Button
            className="w-fit"
            disabled={!allAnswered || submitting}
            onClick={onSubmit}
          >
            {submitting && <Spinner />}
            <Trans message={submitting ? 'Submitting...' : 'Submit quiz'} />
          </Button>
        </>
      )}

      {attemptsLoading || attempts.length > 0 ? (
        <Card.Root size="sm" className="gap-3 p-3 sm:p-4">
          <Card.Header className="p-0">
            <Card.Title className="text-sm">
              <Trans message="Attempt history" />
            </Card.Title>
          </Card.Header>
          <Card.Content className="flex flex-col gap-2 p-0">
            {attemptsLoading ? (
              <Skeleton className="h-12 w-full rounded-card" />
            ) : (
              attempts.map(attempt => (
                <div
                  key={attempt.id}
                  className="flex items-center justify-between gap-3 rounded-card border p-3 text-sm"
                >
                  <span className="text-muted-foreground">
                    {new Date(attempt.created_at).toLocaleString()}
                  </span>
                  <span className="flex items-center gap-2">
                    <span>
                      <Trans
                        message=":score%"
                        values={{score: attempt.score}}
                      />
                    </span>
                    <Badge
                      variant={attempt.passed ? 'positive' : 'destructive'}
                    >
                      {attempt.passed ? (
                        <Trans message="Passed" />
                      ) : (
                        <Trans message="Not passed" />
                      )}
                    </Badge>
                  </span>
                </div>
              ))
            )}
          </Card.Content>
        </Card.Root>
      ) : null}
    </div>
  );
}
