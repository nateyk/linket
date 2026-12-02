/** @vitest-environment jsdom */
import {describe, expect, test} from 'vitest';
import {demoteLessonHeadings} from './demote-lesson-headings';

describe('demoteLessonHeadings', () => {
  test('demotes creator h1s to h2 and leaves everything else alone', () => {
    const out = demoteLessonHeadings(
      '<h1 class="title">Setting Up</h1><p>Body</p><h2>Already h2</h2>',
    );
    expect(out).not.toContain('<h1');
    expect(out).toContain('<h2 class="title">Setting Up</h2>');
    expect(out).toContain('<p>Body</p>');
    expect(out).toContain('<h2>Already h2</h2>');
  });

  test('keeps nested content and attributes of the demoted heading', () => {
    const out = demoteLessonHeadings(
      '<h1 id="intro"><strong>Bold</strong> title</h1>',
    );
    expect(out).toBe('<h2 id="intro"><strong>Bold</strong> title</h2>');
  });

  test('returns html without h1s unchanged', () => {
    const html = '<p>No headings here.</p>';
    expect(demoteLessonHeadings(html)).toBe(html);
  });
});
