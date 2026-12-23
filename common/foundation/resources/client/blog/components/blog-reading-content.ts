import {sanitizeBlogHtml} from './sanitize-blog-html';

export interface BlogHeading {
  id: string;
  text: string;
  level: number;
}

export function readingMinutes(text: string): number {
  const words = text.split(/[\s\u1361]+/u).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

export function prepareBlogContent(html: string, language: 'en' | 'am', documentPath = '') {
  const doc = new DOMParser().parseFromString(sanitizeBlogHtml(html), 'text/html');
  const separatedText = doc.body.innerHTML.replace(/<[^>]*>/g, ' ');
  const text = new DOMParser().parseFromString(separatedText, 'text/html').body.textContent ?? '';
  const words = text.split(/[\s\u1361]+/u).filter(Boolean).length;
  const headings: BlogHeading[] = [];
  for (const heading of doc.body.querySelectorAll('h2, h3')) {
    const text = heading.textContent?.trim();
    if (!text) continue;
    const id = `section-${headings.length + 1}`;
    heading.id = id;
    headings.push({id, text, level: Number(heading.tagName.slice(1))});
    const anchor = doc.createElement('a');
    anchor.setAttribute('href', `${documentPath}#${id}`);
    anchor.textContent = '#';
    anchor.setAttribute('aria-label', language === 'am' ? `ወደ ${text} ክፍል አገናኝ` : `Link to ${text}`);
    anchor.className = 'blog-heading-anchor';
    heading.append(' ', anchor);
  }
  return {
    html: doc.body.innerHTML,
    headings,
    minutes: readingMinutes(text),
    showContents: headings.length >= 3 && words >= 200,
  };
}
