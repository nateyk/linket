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
      '{informativeChapter ?? lessonPositionLabel}',
    );
    expect(headerUse).toBeGreaterThan(-1);
    expect(headerUse).toBeLessThan(lessonPage.indexOf('<LessonVideo'));
    expect(lessonPage).toContain('lessonPositionLabel');
    expect(lessonPage).toContain('Badge variant="outline"');
  });

  test('wires the no-video empty state to overview and next lesson', () => {
    expect(lessonPage).toContain('nextLessonHref');
    expect(lessonPage).toContain('onShowOverview');
    expect(lessonPage).toContain('lesson-overview');
    expect(lessonPage).toContain('showOverview');
  });

  test('shows progress as a percent with next-up in the aside', () => {
    expect(lessonPage).toContain('Progress.Value');
    expect(lessonPage).toContain('Up next: :title');
    expect(lessonPage).toContain(':completed of :total completed');
  });

  test('keeps the action bar under the video with prev/complete/next', () => {
    const videoIndex = lessonPage.indexOf('<LessonVideo');
    const actionsIndex = lessonPage.indexOf('message="Up next"');
    expect(videoIndex).toBeGreaterThan(-1);
    expect(actionsIndex).toBeGreaterThan(videoIndex);
    expect(lessonPage).toContain('Mark complete');
    expect(lessonPage).toContain('sticky bottom-4');
  });

  test('labels tabs with resource count and required quiz', () => {
    expect(lessonPage).toContain('Resources (:count)');
    expect(lessonPage).toContain('message="Required"');
  });

  test('uses Empty states for overview and resources', () => {
    expect(lessonPage).toContain('Empty.Root');
    expect(lessonPage).toContain('No summary added for this lesson yet.');
    expect(lessonPage).toContain('No attachments added yet.');
  });
});
