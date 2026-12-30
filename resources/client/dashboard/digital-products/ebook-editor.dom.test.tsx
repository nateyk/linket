/** @vitest-environment jsdom */
import {render, screen, within} from '@testing-library/react';
import {describe, expect, test} from 'vitest';
import {EbookEditor} from './ebook-editor';

const slots = {
  details: <button>Change book information</button>,
  files: <button>Upload PDF or EPUB</button>,
  sample: <button>Add optional PDF sample</button>,
  pricing: <button>Set book price</button>,
  storefront: <button>Choose storefront</button>,
};

describe('dedicated E-book editor', () => {
  test('uses a book-first five-section layout, not a generic wizard or digital-file tabs', () => {
    render(<EbookEditor {...slots} />);
    expect(screen.getAllByRole('heading', {level: 2}).map(h => h.textContent)).toEqual([
      'Book information',
      'Book files*',
      'Sample pages',
      'Price',
      'Storefront placement',
    ]);
    expect(screen.queryByText('What are you selling?')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  test('uses the native shadcn Card surface with a compact header', () => {
    render(<EbookEditor {...slots} />);
    const section = screen.getByRole('region', {name: 'Book information'});
    expect(section.getAttribute('data-slot')).toBe('product-editor-section');
    const card = section.querySelector('[data-slot="card"]');
    expect(card?.className).toContain('rounded-card');
    expect(card?.className).toContain('ring-1 ring-foreground/10');
    const heading = within(section).getByRole('heading', {level: 2});
    const header = heading.closest('[data-slot="card-header"]');
    expect(header?.classList.contains('border-b')).toBe(false);
    expect(card?.className).toContain('data-[size=sm]:gap-3');
  });

  test('supports PDF or EPUB without repeating instructions in a help popover', () => {
    render(<EbookEditor {...slots} />);
    const bookFiles = screen.getByRole('region', {name: 'Book files'});
    expect(within(bookFiles).getByRole('button', {name: 'Upload PDF or EPUB'})).not.toBeNull();
    expect(within(bookFiles).queryByText(/both files required/i)).toBeNull();
    expect(within(bookFiles).queryByRole('button', {name: 'About this section'})).toBeNull();
  });

  test('keeps optional public sample separate from private book files', () => {
    render(<EbookEditor {...slots} />);
    const books = screen.getByRole('region', {name: 'Book files'});
    const sample = screen.getByRole('region', {name: 'Sample pages'});
    expect(within(books).queryByRole('button', {name: 'Add optional PDF sample'})).toBeNull();
    expect(within(sample).getByRole('button', {name: 'Add optional PDF sample'})).not.toBeNull();
    expect(within(sample).queryByRole('button', {name: 'Upload PDF or EPUB'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'About this section'})).toBeNull();
  });
});
