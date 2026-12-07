import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';

const source = fs.readFileSync(
  path.resolve(
    'resources/client/dashboard/my-learning/course-curriculum-list.tsx',
  ),
  'utf8',
);

describe('course curriculum list', () => {
  test('can hide redundant chapter headers', () => {
    expect(source).toContain('shouldShowChapterHeader');
    expect(source).toContain('courseTitle');
  });

  test('uses the shared accordion and opens the active chapter', () => {
    expect(source).toContain('Accordion.Root');
    expect(source).toContain('Accordion.Trigger');
    expect(source).toContain('Accordion.Content');
    expect(source).toContain('activeChapter ?? chapters[0]');
  });

  test('shows duration on the trailing edge of lesson rows', () => {
    expect(source).toContain('tabular-nums');
    expect(source).toContain('ml-auto');
  });

  test('marks the active lesson, with no next-lesson badge', () => {
    // Fix #2 (D1): the sticky action bar is the one next action, so
    // the drawer row no longer carries an "Up next" badge.
    expect(source).toContain("aria-current={isActive ? 'page' : undefined}");
    expect(source).toContain('bg-primary/10 font-medium text-primary');
    expect(source).not.toContain('Up next');
    expect(source).not.toContain('nextUpId');
  });

  test('shows chapter progress and lesson positions', () => {
    expect(source).toContain('completedCount');
    expect(source).toContain('chapter.lessons.length');
    expect(source).toContain('position');
  });

  test('clamps lesson titles to two lines and closes the drawer on open', () => {
    // Fix #2 (E): two-line clamp instead of single-line truncate, so
    // titles are not cut mid-word; rows report back so the player's
    // drawer can close on navigation.
    expect(source).toContain('line-clamp-2 min-w-0 flex-1');
    expect(source).toContain('onLessonNavigate');
  });
});
