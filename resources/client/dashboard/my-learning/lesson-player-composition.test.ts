import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';

const lessonPage = fs.readFileSync(
  path.resolve(
    'resources/client/dashboard/my-learning/lesson-player-page.tsx',
  ),
  'utf8',
);

describe('lesson player composition', () => {
  test('uses product title for course heading and Your progress aside', () => {
    expect(lessonPage).toMatch(/course\?\.product\?\.title|course\.product\.title/);
    expect(lessonPage).toContain('Your progress');
    expect(lessonPage).toContain('section=courses');
    expect(lessonPage).not.toContain('message="Notes"');
  });

  test('keeps shell state across lesson switches instead of nulling both', () => {
    // Full-page flash came from clearing both before every refetch.
    expect(lessonPage).not.toMatch(
      /setLesson\(null\);\s*setCourse\(null\);/,
    );
  });

  test('does not render course progress in the page header region', () => {
    // Progress belongs in the aside "Your progress" card only.
    expect(lessonPage).toContain('aria-label="Course progress"');
    const headerChunk = lessonPage.slice(
      lessonPage.indexOf('My courses'),
      lessonPage.indexOf('lg:grid-cols-[minmax(0,1fr)_340px]'),
    );
    expect(headerChunk).not.toContain('Progress.Root');
  });

  test('shows the lesson header above the video', () => {
    // The learner must know which lesson they are on before the video.
    const headerUse = lessonPage.indexOf(
      '{informativeChapter ? (',
    );
    expect(headerUse).toBeGreaterThan(-1);
    expect(headerUse).toBeLessThan(lessonPage.indexOf('<LessonVideo'));
    expect(lessonPage).toContain('lessonPositionLabel');
    expect(lessonPage).toContain('Badge variant="outline"');
  });

  test('wires the no-video empty state to overview only (no next action)', () => {
    // Fix #2 (D1): the sticky action bar is the one next action. The
    // Empty keeps "Read lesson overview" and no longer links onward.
    expect(lessonPage).toContain('onShowOverview');
    expect(lessonPage).toContain('lesson-overview');
    expect(lessonPage).toContain('showOverview');
    expect(lessonPage).not.toContain('nextLessonHref');
    expect(lessonPage).not.toContain('Continue to next lesson');
  });

  test('shows progress as a percent with completed count in the aside', () => {
    // Fix #2: one progress display — bar + % + "X of Y completed".
    // The bare fraction and the "Up next" line are gone from the card.
    expect(lessonPage).toContain('Progress.Value');
    expect(lessonPage).toContain(':completed of :total completed');
    expect(lessonPage).not.toContain('Up next: :title');
    expect(lessonPage).not.toContain('{progressCompleted}/{progressTotal}');
  });

  test('keeps the action bar under the video with prev/complete/next', () => {
    const videoIndex = lessonPage.indexOf('<LessonVideo');
    const actionsIndex = lessonPage.indexOf(
      "{lesson.content_type === 'video' ? lessonNavigation : null}",
    );
    expect(lessonPage).toContain(
      "{lesson.content_type !== 'video' ? lessonNavigation : null}",
    );
    expect(videoIndex).toBeGreaterThan(-1);
    expect(actionsIndex).toBeGreaterThan(videoIndex);
    expect(lessonPage).toContain('Mark complete');
    // Fix #2 (D7): the bar is static on compact widths too, so it can
    // never sit under the portal bottom nav. It is no longer sticky.
    expect(lessonPage).not.toContain('sticky bottom-4');
  });

  test('labels tabs with resource count and required quiz', () => {
    expect(lessonPage).toContain('Resources (:count)');
    expect(lessonPage).toContain('message="Required"');
    // Fix #2 (D5): the Resources tab is hidden when the count is 0.
    expect(lessonPage).toContain('lesson.resources.length > 0');
  });

  test('uses an Empty state for the overview', () => {
    expect(lessonPage).toContain('Empty.Root');
    expect(lessonPage).toContain('No summary added for this lesson yet.');
    // Fix #2 (D5): the Resources tab is hidden at 0, so its empty
    // panel is unreachable and removed with the tab.
    expect(lessonPage).not.toContain('No attachments added yet.');
  });

  test('never calls a lesson the last one while the course is loading', () => {
    // Fix #2 (A): lesson + course fetch in parallel, and next/prev
    // render only once the course for *this* lesson has loaded. Until
    // then the bar shows a Skeleton, not "This is the last lesson."
    // The course request fires before the lesson is awaited, so the
    // lesson still renders as soon as it arrives.
    const courseRequestIndex = lessonPage.indexOf(
      'const courseRequest = fetchPortalCourseLearn',
    );
    expect(courseRequestIndex).toBeGreaterThan(-1);
    expect(courseRequestIndex).toBeLessThan(
      lessonPage.indexOf('await fetchPortalLesson'),
    );
    expect(lessonPage).toContain('courseLoadedForLesson');
    expect(lessonPage).toContain('<Skeleton className="h-5 w-40"');
    expect(lessonPage).toContain('This is the last lesson.');
  });

  test('demotes creator h1s so the page keeps one h1', () => {
    // Fix #2 (D3): the course title stays the H1; creator h1s in
    // lesson content/summary become h2 at render time.
    expect(lessonPage).toContain('demoteLessonHeadings(lesson.summary)');
    expect(lessonPage).toContain('demoteLessonHeadings(lesson.content)');
  });

  test('drawer closes on navigation and has a visible close control', () => {
    // Fix #2 (E): controlled Sheet, opt-in close button, close on row
    // click and on lesson change.
    expect(lessonPage).toContain('showCloseButton');
    expect(lessonPage).toContain('curriculumOpen');
    expect(lessonPage).toContain('onLessonNavigate');
    expect(lessonPage).toContain('setCurriculumOpen(false)');
  });

  test('error state offers a way back and a retry', () => {
    // Fix #2 (H): "Back to course" and "Try again" join
    // "Back to My Portal" in the error branch and the !lesson fallback.
    expect(lessonPage).toContain('Back to course');
    expect(lessonPage).toContain('Try again');
    expect(lessonPage).toContain('retryLoad');
  });
});
