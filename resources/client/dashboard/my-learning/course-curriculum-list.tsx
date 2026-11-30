import {Badge} from '@shadcn/badge/badge';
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
  if (chapters.length === 1) {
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
}: {
  courseId: number;
  chapters: CurriculumChapter[];
  completedLessonIds: number[];
  unlockedLessonIds?: number[];
  activeLessonId?: number;
  requireSequential?: boolean;
  courseTitle?: string | null;
}) {
  const flatLessons = chapters.flatMap(chapter => chapter.lessons);
  const activeIndex = flatLessons.findIndex(
    lesson => lesson.id === activeLessonId,
  );
  // The next lesson a learner should open: the first incomplete lesson
  // after the active one, falling back to the first incomplete lesson.
  const nextUpId =
    flatLessons
      .slice(activeIndex + 1)
      .find(lesson => !completedLessonIds.includes(lesson.id))?.id ??
    flatLessons.find(lesson => !completedLessonIds.includes(lesson.id))?.id;

  return (
    <div className="flex flex-col">
      {chapters.map((chapter, chapterIndex) => {
        const chapterStart = chapters
          .slice(0, chapterIndex)
          .reduce((sum, previous) => sum + previous.lessons.length, 0);
        const completedCount = chapter.lessons.filter(lesson =>
          completedLessonIds.includes(lesson.id),
        ).length;
        return (
          <div key={chapter.id} className="border-b last:border-b-0">
            {shouldShowChapterHeader(chapters, chapter, courseTitle) ? (
              <div className="flex items-center justify-between gap-2 bg-secondary/50 px-4 py-2">
                <p className="min-w-0 truncate text-sm font-medium text-foreground">
                  {chapter.title}
                </p>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {completedCount}/{chapter.lessons.length}
                </span>
              </div>
            ) : null}
            <div className="flex flex-col">
              {chapter.lessons.map((lesson, lessonIndex) => {
                const position = chapterStart + lessonIndex + 1;
                const completed = completedLessonIds.includes(lesson.id);
                const unlocked = unlockedLessonIds
                  ? unlockedLessonIds.includes(lesson.id)
                  : !requireSequential || lesson.locked !== true;
                const isActive = activeLessonId === lesson.id;
                const isNextUp = lesson.id === nextUpId && !isActive;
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
                        <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <PlayIcon className="size-3.5" aria-hidden="true" />
                        </span>
                      ) : !unlocked ? (
                        <LockIcon
                          className="size-4 text-muted-foreground/50"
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
                        'min-w-0 flex-1 truncate',
                        isActive ? 'font-medium text-foreground' : 'text-foreground',
                        completed && !isActive ? 'text-muted-foreground' : null,
                      )}
                    >
                      {lesson.title}
                    </span>
                    {isNextUp && !completed ? (
                      <Badge variant="outline" className="shrink-0">
                        <Trans message="Up next" />
                      </Badge>
                    ) : null}
                    {duration ? (
                      <span className="ml-auto flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                        <ClockIcon className="size-3" aria-hidden="true" />
                        {duration}
                      </span>
                    ) : null}
                    <span className="sr-only">
                      {completed ? <Trans message="(completed)" /> : null}
                      {isActive ? <Trans message="(current lesson)" /> : null}
                      {isNextUp && !completed ? (
                        <Trans message="(up next)" />
                      ) : null}
                    </span>
                  </>
                );

                if (!canOpen) {
                  return (
                    <div
                      key={lesson.id}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm opacity-70"
                    >
                      {content}
                    </div>
                  );
                }

                return (
                  <Link
                    key={lesson.id}
                    to={`/my-portal/courses/${courseId}/lessons/${lesson.id}`}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                      isActive ? 'bg-secondary font-medium' : 'hover:bg-secondary/50',
                    )}
                  >
                    {content}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
      {!chapters.length ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">
          <Trans message="No lessons published yet." />
        </p>
      ) : null}
    </div>
  );
}
