/** @vitest-environment jsdom */
import {expect, test} from 'vitest';
import {prepareBlogContent} from './blog-reading-content';

test('creates accessible section links after sanitizing article HTML', () => {
  const result = prepareBlogContent('<h2>Start</h2><p>Safe</p><h3>Details</h3><script>alert(1)</script>', 'en');
  expect(result.headings).toEqual([
    {id: 'section-1', text: 'Start', level: 2},
    {id: 'section-2', text: 'Details', level: 3},
  ]);
  expect(result.html).toContain('href="#section-1"');
  expect(result.html).toContain('aria-label="Link to Start"');
  expect(result.html).not.toContain('<script>');
  expect(result.showContents).toBe(false);
});

test('counts Ethiopic words and shows contents for long articles', () => {
  const words = Array(205).fill('ሰላም').join('፡');
  const result = prepareBlogContent(`<h2>መግቢያ</h2><p>${words}</p><h2>ምሳሌ</h2><h3>ማጠቃለያ</h3>`, 'am');
  expect(result.minutes).toBe(2);
  expect(result.showContents).toBe(true);
  expect(result.html).toContain('ወደ መግቢያ ክፍል አገናኝ');
});

test('keeps section links on the article when the document has a base URL', () => {
  const result = prepareBlogContent('<h2>Start</h2>', 'en', '/blog/guide');
  const doc = new DOMParser().parseFromString(
    '<base href="https://link.et/"><div>' + result.html + '</div>',
    'text/html',
  );
  expect(doc.querySelector('a')?.href).toBe('https://link.et/blog/guide#section-1');
});
