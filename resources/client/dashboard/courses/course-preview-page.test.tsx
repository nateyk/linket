import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';

describe('course preview page', () => {
  test('registers a human-readable owner preview route', () => {
    const routes = fs.readFileSync(
      path.resolve('resources/client/dashboard/dashboard-routes.tsx'),
      'utf8',
    );
    const builder = fs.readFileSync(
      path.resolve('resources/client/dashboard/courses/course-builder-page.tsx'),
      'utf8',
    );
    const preview = fs.readFileSync(
      path.resolve('resources/client/dashboard/courses/course-preview-page.tsx'),
      'utf8',
    );

    expect(routes).toContain("path: 'items/:productId/course/preview'");
    expect(builder).toContain('course/preview');
    expect(builder).not.toContain('/preview?preview=1');
    expect(preview).toContain('/api/v1/courses/${courseId}/preview');
    expect(preview).toContain('ProductCover');
    expect(preview).toContain('Preview mode');
    expect(preview).toContain('Course curriculum');
    expect(preview).toContain('max-w-3xl');
  });

  test('description is shown as plain text, never raw HTML', () => {
    const preview = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/courses/course-preview-page.tsx',
      ),
      'utf8',
    );

    // The description is stored as rich text; rendering it raw would show
    // literal <p>… tags. It must be stripped, like the digital/e-book
    // customer preview does.
    expect(preview).toContain('plainText(course.product.description)');
    expect(preview).not.toContain('{course.product.description}</p>');
  });

  test('lesson and chapter counts pluralise and the price reads in ETB', () => {
    const preview = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/courses/course-preview-page.tsx',
      ),
      'utf8',
    );

    expect(preview).not.toContain(':lessons lessons in :chapters chapters');
    expect(preview).not.toContain("':count total lessons'");
    expect(preview).toContain('[one :count lesson|other :count lessons]');
    expect(preview).toContain('[one :count chapter|other :count chapters]');
    // The edit form prices in ETB; the preview must not switch to "Br".
    expect(preview).toContain("symbol: 'ETB'");
    expect(preview).not.toContain('formatMoney(course.product.price_cents');
    expect(preview).toContain('course.product.price_cents === 0');
    expect(preview).toContain('<Trans message="Free" />');
    expect(preview).toContain('Add a cover image in course settings.');
  });

  test('one Back to builder action and a disabled Buy now affordance', () => {
    const preview = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/courses/course-preview-page.tsx',
      ),
      'utf8',
    );

    expect(preview.match(/Back to builder/g)?.length).toBe(1);
    expect(preview).toContain('<Button disabled');
    expect(preview).toContain("message=\"Buy now\"");
    expect(preview).toContain(
      'Preview only. Buying and downloading are unavailable here.',
    );
  });
});
