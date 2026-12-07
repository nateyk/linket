import {Accordion} from '@shadcn/accordion/accordion';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import {CheckIcon, CircleIcon, ClockIcon, LockIcon, PlayIcon} from 'lucide-react';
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
  chapters: CurriculumChapter[],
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
        <div className="flex flex-col bg-muted/40">
          {chapter.lessons.map((lesson, lessonIndex) => {
            const position = chapterStart + lessonIndex + 1;
            const completed = completedLessonIds.includes(lesson.id);
            const unlocked = unlockedLessonIds
              ? unlockedLessonIds.includes(lesson.id)
              : !requireSequential || lesson.locked !== true;
            const isActive = activeLessonId === lesson.id;
            const duration = formatDuration(lesson.duration_seconds);
            const canOpen = lesson.status === 'published' && unlocked;

            const content = (
              <>
                <span
                  aria-hidden="true"
                  className="w-4 shrink-0 text-center text-xs tabular-nums text-muted-foreground"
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
                    'line-clamp-2 min-w-0 flex-1',
                    isActive ? 'font-medium text-primary' : 'text-foreground',
                    completed && !isActive ? 'text-muted-foreground' : null,
                  )}
                >
                  {lesson.title}
                </span>
                {duration ? (
                  <span className="ml-auto flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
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
                  className="flex min-h-11 w-full items-center gap-2.5 px-4 py-2.5 text-start text-sm opacity-70"
                >
                  {content}
                </div>
              );
            }

            return (
              <Link
                key={lesson.id}
                to={`/myportal/courses/${courseId}/lessons/${lesson.id}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={onLessonNavigate}
                className={cn(
                  'flex min-h-11 w-full items-center gap-2.5 px-4 py-2.5 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  isActive ? 'bg-primary/10 font-medium text-primary' : 'hover:bg-accent',
                )}
              >
                {content}
              </Link>
            );
          })}
        </div>
        );

        if (chapters.length === 1 && !shouldShowChapterHeader(chapters, chapter, courseTitle)) {
          return <div key={chapter.id}>{lessonRows}</div>;
        }

        return (
          <Accordion.Item key={chapter.id} value={String(chapter.id)}>
            <Accordion.Trigger headingRender={<h3 />} className="min-h-11 gap-2 px-4 py-3 hover:no-underline">
              <span className="min-w-0 flex-1 break-words text-start">
                {chapter.title.trim() || (
                  <Trans message="Chapter :number" values={{number: chapterIndex + 1}} />
                )}
              </span>
              <span className="shrink-0 text-xs font-normal tabular-nums text-muted-foreground">
                {completedCount}/{chapter.lessons.length}
              </span>
            </Accordion.Trigger>
            <Accordion.Content className="px-0 pb-0">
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
