/** @vitest-environment jsdom */
import {render, screen} from '@testing-library/react';
import {expect, test} from 'vitest';
import {DigitalProductEditor} from './digital-product-editor';
import {EbookEditor} from './ebook-editor';
import {AudioEditor} from './audio-editor';

const fields = {
  details: <input aria-label="Product name" defaultValue="Draft title" />,
  files: <button>Upload buyer file</button>,
  sample: <button>Upload optional sample</button>,
  pricing: <input aria-label="Product price" defaultValue="40" />,
  storefront: <button>Choose Storefront</button>,
};

test.each([
  ['digital', DigitalProductEditor, 'Product details', 'Files buyers receive', 'Sample PDF'],
  ['ebook', EbookEditor, 'Book information', 'Book files', 'Sample pages'],
  ['audio', AudioEditor, 'Audio information', 'Full audio files', 'Preview clips'],
] as const)('%s renders all sections in a two-column layout', (_type, Editor, details, files, sample) => {
  const view = render(<Editor {...fields} />);

  expect(screen.getByRole('region', {name: details})).toBeTruthy();
  expect(screen.getByRole('region', {name: files})).toBeTruthy();
  expect(screen.getByRole('region', {name: sample}).getAttribute('aria-describedby')).toBeTruthy();
  expect(screen.getAllByText('Optional')).toHaveLength(2);
  expect(screen.getByRole('region', {name: 'Price'})).toBeTruthy();
  expect(screen.getByRole('region', {name: 'Storefront placement'})).toBeTruthy();
  expect(screen.getByRole('textbox', {name: 'Product name'})).toBeTruthy();
  expect(screen.getByRole('textbox', {name: 'Product price'})).toBeTruthy();
  expect(view.container.querySelectorAll('[data-slot="product-editor-section"]')).toHaveLength(5);
});
