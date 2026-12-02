import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';

const source = fs.readFileSync(
  path.resolve('resources/client/dashboard/my-learning/course-learn-page.tsx'),
  'utf8',
);

describe('course learn page curriculum panel', () => {
  test('matches the player progress rendering and curriculum header', () => {
    // Fix #2 (C/F): the course overview shows the same progress facts
    // as the lesson player — bar + % + "X of Y completed", no bare
    // fraction — and the same curriculum header: text-sm, no PlayIcon,
    // lesson count instead of the fraction.
    expect(source).toContain('Your progress');
    expect(source).toContain('Progress.Value');
    expect(source).toContain(':completed of :total completed');
    expect(source).toContain(':count lessons');
    expect(source).not.toContain(':percent% complete');
    expect(source).not.toContain(
      '{course.progress.completed}/{course.progress.total}',
    );
  });
});
