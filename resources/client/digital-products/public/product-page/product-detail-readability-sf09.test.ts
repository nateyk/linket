import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';

const read = (relative: string) =>
  fs.readFileSync(
    path.resolve('resources/client/digital-products/public/product-page', relative),
    'utf8',
  );

describe('SF-09 product detail reading hierarchy', () => {
  test('wraps long titles, descriptions and multilingual learning outcomes', () => {
    const summary = read('product-summary.tsx');
    const overview = read('product-overview.tsx');
    const faq = read('product-faq.tsx');
    expect(summary).toContain('text-pretty [overflow-wrap:anywhere]');
    expect(summary).toContain('leading-[1.25]');
    expect(overview).toContain('whitespace-pre-line');
    expect(overview).toContain('[overflow-wrap:anywhere]');
    expect(faq).toContain('[overflow-wrap:anywhere]');
  });

  test('keeps course totals out of the title and creator summary', () => {
    const summary = read('product-summary.tsx');
    expect(summary).not.toContain('lessons_count');
    expect(summary).not.toContain('chapters_count');
    expect(summary).toContain('data-slot="product-type-badge"');
    expect(summary).not.toContain('files_count');
  });

  test('keeps free FAQ conditional and paid refund policy visible for relevant purchases', () => {
    const faq = read('product-faq.tsx');
    expect(faq).toContain("product.payment_mode === 'free'");
    expect(faq).toContain('Complete the free checkout');
    expect(faq).toContain('if (!isFree)');
    expect(faq).toContain('What is the refund policy?');
    expect(faq).toContain('/account/purchases?section=orders');
    expect(faq).toContain('href="/myportal?recovery=1"');
  });
});
