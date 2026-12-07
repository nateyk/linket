/**
 * Demote creator `<h1>`s in lesson content/summary to `<h2>` at render
 * time, so the lesson page keeps exactly one H1 (the lesson title).
 *
 * The stored content is never changed — this runs on the HTML string
 * just before it is rendered. It parses with DOMParser, the same
 * approach as `sanitizeBlogHtml`, rather than a regex over HTML: only
 * the tag name changes, attributes and children move over untouched.
 * Headings below h1 are left alone.
 */
export function demoteLessonHeadings(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const h1 of Array.from(doc.body.querySelectorAll('h1'))) {
    const h2 = doc.createElement('h2');
    for (const attr of Array.from(h1.attributes)) {
      h2.setAttribute(attr.name, attr.value);
    }
    h2.append(...Array.from(h1.childNodes));
    h1.replaceWith(h2);
  }
  return doc.body.innerHTML;
}
