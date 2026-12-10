/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {useState} from 'react';
import {afterEach, expect, test} from 'vitest';
import {ProductSearchSettings} from './product-search-settings';
import {productSearchPayload} from './product-search-text';

afterEach(cleanup);

function Editor() {
  const [value, setValue] = useState({seoNoindex: false, seoTitle: 'Saved search title', seoDescription: ''});
  return (
    <ProductSearchSettings
      value={value}
      onChange={next => setValue({...next, seoNoindex: Boolean(next.seoNoindex)})}
      title="Guide"
      description="<p>Learn at your own pace</p>"
      coverUrl="/storage/guide.png"
      storefront={{name: 'Mela', short_url: 'https://link.et/mela'}}
      productId={42}
    />
  );
}

test('saved search settings hydrate and both previews update and fall back as edited', () => {
  const {container} = render(<Editor />);
  const visibility = screen.getByRole('switch', {name: 'Hide this page from search engines'});
  expect(visibility.getAttribute('aria-checked')).toBe('false');
  fireEvent.click(visibility);
  expect(visibility.getAttribute('aria-checked')).toBe('true');
  const title = screen.getByLabelText('Search title') as HTMLInputElement;
  const description = screen.getByLabelText('Search description') as HTMLTextAreaElement;
  expect(title.value).toBe('Saved search title');
  expect(title.maxLength).toBe(80);
  expect(description.maxLength).toBe(160);
  expect(screen.getAllByText('Saved search title', {selector: 'p'})).toHaveLength(2);
  expect(screen.getAllByText('Learn at your own pace', {selector: 'p'})).toHaveLength(2);
  expect(screen.getByText('https://link.et/mela/products/42')).toBeTruthy();
  expect(container.querySelector('img')?.getAttribute('src')).toBe('/storage/guide.png');

  fireEvent.change(title, {target: {value: 'New search title'}});
  fireEvent.change(description, {target: {value: 'New summary'}});
  expect(screen.getAllByText('New search title', {selector: 'p'})).toHaveLength(2);
  expect(description.value).toBe('New summary');
  expect(screen.getAllByText('New summary', {selector: 'p'})).toHaveLength(2);

  fireEvent.change(title, {target: {value: ''}});
  fireEvent.change(description, {target: {value: ''}});
  expect(screen.getAllByText('Guide - Mela', {selector: 'p'})).toHaveLength(2);
  expect(screen.getAllByText('Learn at your own pace', {selector: 'p'})).toHaveLength(2);
});

test('uses a branded cover and a short placeholder for a long listing description', () => {
  const {container} = render(<ProductSearchSettings
    value={{seoTitle: '', seoDescription: ''}}
    onChange={() => {}}
    title="Guide"
    description={`<p>${'Extensive product description. '.repeat(20)}</p>`}
    coverUrl=""
    errors={{seo_title: 'Search title is too long'}}
  />);
  expect(screen.getByRole('textbox', {name: 'Search title'})).toBeTruthy();
  expect(screen.getByRole('textbox', {name: 'Search description'}).getAttribute('placeholder')?.length).toBe(160);
  expect(container.querySelector('img')?.getAttribute('src')).toBe('https://media.link.et/images/linket-share.png');
  expect(screen.getByText('Search title is too long')).toBeTruthy();
});

test('serialization preserves omitted fields and explicitly clears blank overrides', () => {
  expect(productSearchPayload({})).toEqual({});
  expect(productSearchPayload({seoTitle: '  Guide  '})).toEqual({seo_title: 'Guide'});
  expect(productSearchPayload({seoTitle: '', seoDescription: '  '})).toEqual({
    seo_title: null,
    seo_description: null,
  });
});

test('counters count what search will show, not just what was typed', () => {
  // With no explicit SEO text, the fields show the product title and
  // description as placeholders and the previews use them — the counters
  // used to read 0/80 and 0/160 in exactly this state.
  render(
    <ProductSearchSettings
      value={{seoTitle: '', seoDescription: ''}}
      onChange={() => {}}
      title="Guide"
      description="<p>Learn at your own pace</p>"
      coverUrl=""
      storefront={{name: 'Mela'}}
    />,
  );
  expect(screen.getByText('12/80')).toBeTruthy();
  expect(screen.getByText('22/160')).toBeTruthy();
});

test('counters follow the typed value once it replaces the fallback', () => {
  render(<Editor />);
  expect(screen.getByText('18/80')).toBeTruthy();
  expect(screen.getByText('22/160')).toBeTruthy();
});
