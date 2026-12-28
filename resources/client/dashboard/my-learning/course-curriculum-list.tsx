import {purchasePageHref} from '@app/digital-products/public/account-purchases-paths';
import {Accordion} from '@shadcn/accordion/accordion';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import {
  CheckIcon,
  CircleIcon,
  ClockIcon,
  LockIcon,
  PlayIcon,
} from 'lucide-react';
import {Link} from 'react-router';

export type CurriculumLesson = {
  id: number;
  title: string;
  status: string;
  locked?: boolean;
  duration_seconds?: number | null;
};

export type CurriculumChapter = {
  id: number;
  title: string;
  lessons: CurriculumLesson[];
};

function formatDuration(seconds?: number | null): string | null {
  if (!seconds || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function shouldShowChapterHeader(
  chapter: CurriculumChapter,
  courseTitle?: string | null,
): boolean {
  const title = chapter.title.trim();
  if (!title) {
    return false;
  }
  if (/^course curriculum$/i.test(title)) {
    return false;
  }
  if (courseTitle && title.toLowerCase() === courseTitle.trim().toLowerCase()) {
    return false;
  }
  return true;
}

function CurriculumLessonRow({
  lesson,
  position,
  courseId,
  completed,
  unlocked,
  isActive,
  onLessonNavigate,
}: {
  lesson: CurriculumLesson;
  position: number;
  courseId: number;
  completed: boolean;
  unlocked: boolean;
  isActive: boolean;
  onLessonNavigate?: () => void;
}) {
  const duration = formatDuration(lesson.duration_seconds);
  const canOpen = lesson.status === 'published' && unlocked;

  const content = (
    <>
      <span
        aria-hidden="true"
        className="w-4 shrink-0 text-center text-xs text-muted-foreground tabular-nums"
      >
        {position}
      </span>
      <div className="shrink-0">
        {completed ? (
          <span className="flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <CheckIcon className="size-2.5" aria-hidden="true" />
          </span>
        ) : isActive ? (
          <span className="flex size-4 items-center justify-center rounded-full bg-primary/10 text-primary">
            <PlayIcon className="size-3" aria-hidden="true" />
          </span>
        ) : !unlocked ? (
          <LockIcon
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
        ) : (
          <CircleIcon
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
        )}
      </div>
      <span
        className={cn(
          'min-w-0 flex-1 break-words',
          isActive ? 'font-semibold text-foreground' : 'text-foreground',
          completed && !isActive ? 'text-muted-foreground' : null,
        )}
      >
        {lesson.title}
      </span>
      {duration ? (
        <span className="ml-auto flex shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums">
          <ClockIcon className="size-3" aria-hidden="true" />
          {duration}
        </span>
      ) : null}
      <span className="sr-only">
        {completed ? <Trans message="(completed)" /> : null}
        {isActive ? <Trans message="(current lesson)" /> : null}
        {!canOpen ? <Trans message="(locked)" /> : null}
      </span>
    </>
  );

  if (!canOpen) {
    return (
      <div
        key={lesson.id}
        className="flex min-h-11 w-full items-center gap-2.5 px-4 py-2.5 text-start text-sm"
      >
        {content}
      </div>
    );
  }

  return (
    <Link
      key={lesson.id}
      to={purchasePageHref(`/myportal/courses/${courseId}/lessons/${lesson.id}`)}
      aria-current={isActive ? 'page' : undefined}
      onClick={onLessonNavigate}
      className={cn(
        'flex min-h-11 w-full items-center gap-2.5 px-4 py-2.5 text-start text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset',
        isActive ? 'bg-primary/10 font-medium text-foreground' : 'hover:bg-accent',
      )}
    >
      {content}
    </Link>
  );
}

export function CourseCurriculumList({
  courseId,
  chapters,
  completedLessonIds,
  unlockedLessonIds,
  activeLessonId,
  requireSequential,
  courseTitle,
  onLessonNavigate,
}: {
  courseId: number;
  chapters: CurriculumChapter[];
  completedLessonIds: number[];
  unlockedLessonIds?: number[];
  activeLessonId?: number;
  requireSequential?: boolean;
  courseTitle?: string | null;
  // Called when a lesson row is opened — e.g. so the lesson player's
  // curriculum drawer can close on navigation. Optional: the course
  // overview page renders the same list with no drawer to close.
  onLessonNavigate?: () => void;
}) {
  const activeChapter = chapters.find(chapter =>
    chapter.lessons.some(lesson => lesson.id === activeLessonId),
  );
  const defaultChapter = activeChapter ?? chapters[0];

  return (
    <Accordion.Root
      key={`${courseId}:${defaultChapter?.id ?? ''}`}
      multiple
      className="gap-2 p-3"
      defaultValue={defaultChapter ? [String(defaultChapter.id)] : []}
    >
      {chapters.map((chapter, chapterIndex) => {
        const chapterStart = chapters
          .slice(0, chapterIndex)
          .reduce((sum, previous) => sum + previous.lessons.length, 0);
        const completedCount = chapter.lessons.filter(lesson =>
          completedLessonIds.includes(lesson.id),
        ).length;
        const lessonRows = (
          <div className="flex flex-col divide-y divide-border bg-background">
            {chapter.lessons.map((lesson, lessonIndex) => (
              <CurriculumLessonRow
                key={lesson.id}
                lesson={lesson}
                position={chapterStart + lessonIndex + 1}
                courseId={courseId}
                completed={completedLessonIds.includes(lesson.id)}
                unlocked={
                  unlockedLessonIds
                    ? unlockedLessonIds.includes(lesson.id)
                    : !requireSequential || lesson.locked !== true
                }
                isActive={activeLessonId === lesson.id}
                onLessonNavigate={onLessonNavigate}
              />
            ))}
          </div>
        );

        if (
          chapters.length === 1 &&
          !shouldShowChapterHeader(chapter, courseTitle)
        ) {
          return (
            <div
              key={chapter.id}
              className="overflow-hidden rounded-card-sm border border-border"
            >
              {lessonRows}
            </div>
          );
        }

        return (
          <Accordion.Item
            key={chapter.id}
            value={String(chapter.id)}
            className="rounded-card-sm border border-border data-open:bg-muted/50"
          >
            <Accordion.Trigger
              headingRender={<h3 />}
              className="min-h-12 gap-2 px-3 py-3 font-semibold hover:bg-accent/70 hover:no-underline"
            >
              <span className="min-w-0 flex-1 text-start break-words">
                {chapter.title.trim() || (
                  <Trans
                    message="Chapter :number"
                    values={{number: chapterIndex + 1}}
                  />
                )}
              </span>
              <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
                <span aria-hidden="true">
                  {completedCount}/{chapter.lessons.length}
                </span>
                <span className="sr-only">
                  <Trans
                    message=":completed of :total completed"
                    values={{
                      completed: completedCount,
                      total: chapter.lessons.length,
                    }}
                  />
                </span>
              </span>
            </Accordion.Trigger>
            <Accordion.Content className="border-t border-border px-0 pb-0">
              {lessonRows}
            </Accordion.Content>
          </Accordion.Item>
        );
      })}
      {!chapters.length ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">
          <Trans message="No lessons published yet." />
        </p>
      ) : null}
    </Accordion.Root>
  );
}
