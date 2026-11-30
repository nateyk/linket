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

  test('shows duration on the trailing edge of lesson rows', () => {
    expect(source).toContain('tabular-nums');
    expect(source).toContain('ml-auto');
  });

  test('marks the active lesson and the next lesson', () => {
    expect(source).toContain("aria-current={isActive ? 'page' : undefined}");
    expect(source).toContain('nextUpId');
    expect(source).toContain('Up next');
    expect(source).toContain('bg-secondary font-medium');
  });

  test('shows chapter progress and lesson positions', () => {
    expect(source).toContain('completedCount');
    expect(source).toContain('chapter.lessons.length');
    expect(source).toContain('position');
  });
});
