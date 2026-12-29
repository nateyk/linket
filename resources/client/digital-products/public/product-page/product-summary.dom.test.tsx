/** @vitest-environment jsdom */
import {render, screen, within} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import type {PublicDigitalProduct} from '../digital-product-public-pages';
import {ProductGallery} from './product-gallery';
import {ProductSummary} from './product-summary';

const baseProduct: PublicDigitalProduct = {
  id: 17,
  title: 'Brand guide',
  currency: 'ETB',
  price_cents: 0,
  files_count: 3,
  cover: {url: '/cover.webp'},
};

function renderProduct(product: PublicDigitalProduct) {
  return render(
    <>
      <section aria-label="Product cover">
        <ProductGallery product={product} />
      </section>
      <section aria-label="Product information">
        <ProductSummary product={product} biolink={{id: 4, name: 'Creator'}} />
      </section>
    </>,
  );
}

describe('public product identity', () => {
  it.each([
    ['download', false, 'Digital download'],
    ['ebook', false, 'Ebook'],
    ['audio', false, 'Audio'],
    ['course', true, 'Course'],
    [undefined, true, 'Course'],
  ] as const)(
    'shows %s type in the summary, not over the cover',
    (type, is_course, label) => {
      renderProduct({...baseProduct, type, is_course});
      const cover = within(screen.getByRole('region', {name: 'Product cover'}));
      const summary = within(
        screen.getByRole('region', {name: 'Product information'}),
      );
      expect(cover.getByRole('img', {name: baseProduct.title})).toBeTruthy();
      expect(cover.queryByText(label)).toBeNull();
      expect(
        summary.getByRole('heading', {level: 1, name: baseProduct.title}),
      ).toBeTruthy();
      expect(
        summary
          .getByText(label)
          .closest('span')
          ?.querySelector('svg[aria-hidden="true"]'),
      ).toBeTruthy();
      expect(summary.queryByText('3 files')).toBeNull();
      expect(summary.getByText('By Creator')).toBeTruthy();
    },
  );
});
