/** @vitest-environment jsdom */
import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import {ServiceGallery} from './service-gallery';

const gallery = [
  {id: 1, url: 'https://cdn.test/gallery-one.jpg'},
  {id: 2, url: 'https://cdn.test/gallery-two.jpg'},
];

describe('public service gallery', () => {
  it('shows the cover when the service has no gallery', () => {
    render(
      <ServiceGallery
        cover={{url: 'https://cdn.test/cover.jpg'}}
        images={[]}
        title="Logo design"
      />,
    );

    expect(screen.getByRole('img', {name: 'Logo design'})).toHaveProperty(
      'src',
      'https://cdn.test/cover.jpg',
    );
  });

  it('leads with the cover and keeps the gallery as thumbnails', () => {
    render(
      <ServiceGallery
        cover={{url: 'https://cdn.test/cover.jpg'}}
        images={gallery}
        title="Logo design"
      />,
    );

    expect(screen.getByRole('img', {name: 'Logo design'})).toHaveProperty(
      'src',
      'https://cdn.test/cover.jpg',
    );
    expect(screen.getByRole('button', {name: 'Logo design 1'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Logo design 2'})).toBeTruthy();
  });

  it('does not repeat the cover when it is also in the gallery', () => {
    render(
      <ServiceGallery
        cover={{url: 'https://cdn.test/gallery-one.jpg'}}
        images={gallery}
        title="Logo design"
      />,
    );

    // Cover plus two gallery images would render three thumbnails; the
    // duplicate must collapse so the visitor can still click through.
    expect(screen.getByRole('button', {name: 'Logo design 1'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Logo design 2'})).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'Logo design 3'})).toBeNull();
  });

  it('still shows the placeholder when there is no cover and no gallery', () => {
    const {container} = render(
      <ServiceGallery images={[]} title="Logo design" />,
    );

    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('shows the gallery alone when no cover is set', () => {
    render(<ServiceGallery images={gallery} title="Logo design" />);

    expect(screen.getByRole('img', {name: 'Logo design'})).toHaveProperty(
      'src',
      'https://cdn.test/gallery-one.jpg',
    );
  });

  it('keeps full images, theme-shaped thumbnails, and a stable thumbnail strip', () => {
    render(
      <ServiceGallery
        cover={{url: 'https://cdn.test/cover.jpg'}}
        images={gallery}
        title="Logo design"
      />,
    );

    const hero = screen.getByRole('img', {name: 'Logo design'});
    expect(hero.className).toContain('object-contain');
    expect(hero.className).not.toContain('object-cover');

    const thumbStrip = screen.getByRole('group', {name: 'Service gallery'});
    expect(thumbStrip.className).toContain('overflow-x-auto');

    const firstThumb = screen.getByRole('button', {name: 'Logo design 1'});
    const secondThumb = screen.getByRole('button', {name: 'Logo design 2'});
    expect(firstThumb.getAttribute('aria-current')).toBe('true');
    expect(firstThumb.className).toContain('rounded-card-xs');
    expect(firstThumb.className).toContain('w-14');
    expect(firstThumb.className).not.toContain('transition-shadow');
    expect(firstThumb.getAttribute('aria-controls')).toBe(hero.parentElement?.id);
    expect(secondThumb.querySelector('img')?.className).toContain('object-contain');
    expect(secondThumb.querySelector('img')?.className).toContain('w-auto');

    fireEvent.click(secondThumb);
    expect(screen.getByRole('img', {name: 'Logo design'})).toHaveProperty(
      'src',
      'https://cdn.test/gallery-one.jpg',
    );
    expect(secondThumb.getAttribute('aria-current')).toBe('true');

    fireEvent.error(screen.getByRole('img', {name: 'Logo design'}));
    expect(screen.getByText('Image not available')).toBeTruthy();
    expect(secondThumb.className).toContain('w-14');
  });
});
