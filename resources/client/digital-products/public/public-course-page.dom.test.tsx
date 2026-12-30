/** @vitest-environment jsdom */
import {cleanup, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {
  PublicDigitalProductPage,
  type DigitalProductPageData,
} from './digital-product-public-pages';

const {get} = vi.hoisted(() => ({get: vi.fn()}));
vi.mock('@common/http/query-client', () => ({apiClient: {get}}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({branding: {site_name: 'Linket'}, biolink: {}}),
}));
vi.mock('@ui/themes/use-is-dark-mode', () => ({useIsDarkMode: () => false}));

afterEach(() => {
  cleanup();
  get.mockReset();
});

const course: DigitalProductPageData['product'] = {
  id: 1,
  title: 'Build a practical digital product',
  type: 'course',
  is_course: true,
  course_id: 4,
  currency: 'ETB',
  price_cents: 0,
  payment_mode: 'free',
  chapters_count: 2,
  lessons_count: 3,
  can_buy: true,
};

const chapters = [
  {
    id: 1,
    title: 'Define the offer',
    lessons: [{id: 10, title: 'Find a buyer', duration_seconds: 300}],
  },
  {
    id: 2,
    title: 'Test delivery with a second account',
    lessons: [
      {id: 11, title: 'Prepare the download', duration_seconds: 240},
      {id: 12, title: 'Send a test order', duration_seconds: 360},
    ],
  },
];

function renderCourse(overrides: Partial<DigitalProductPageData> = {}) {
  render(
    <MemoryRouter>
      <PublicDigitalProductPage
        data={{
          biolink: {id: 1, name: 'Demo store', is_verified: true},
          product: course,
          reviews_enabled: false,
          back_url: '/demo',
          ...overrides,
        }}
      />
    </MemoryRouter>,
  );
}

describe('public course reading layout', () => {
  it('shows course totals in the purchase rail and renders the curriculum as expandable rows', async () => {
    get.mockResolvedValueOnce({data: {data: {chapters}}});
    const user = userEvent.setup();
    renderCourse({
      appearance: {
        btnConfig: {variant: 'glass', radius: 'rounded-none', shadow: 'hard'},
      },
    });

    const hero = screen
      .getByRole('heading', {level: 1})
      .closest('[data-slot="card"]')!;
    expect(within(hero as HTMLElement).queryByText('3 lessons')).toBeNull();
    expect(
      within(hero as HTMLElement).queryByText('Image not available'),
    ).toBeNull();
    expect(
      within(screen.getByRole('complementary')).getByText('3 lessons'),
    ).toBeTruthy();
    const tabs = screen.getByRole('tablist') as HTMLElement;
    expect(tabs.getAttribute('data-variant')).toBe('default');
    expect(tabs.parentElement?.className).toContain('overflow-x-auto');
    expect(tabs.parentElement?.parentElement?.className).toContain('sticky');
    expect(within(tabs).getAllByRole('tab')[0].className).toContain('rounded-button');

    await user.click(screen.getByRole('tab', {name: 'Curriculum'}));
    const curriculum = within(screen.getByRole('tabpanel'));
    expect(await curriculum.findByText('Find a buyer')).toBeTruthy();
    expect(curriculum.getByText('15 min')).toBeTruthy();
    const first = curriculum.getByRole('button', {name: /Define the offer/});
    const second = curriculum.getByRole('button', {name: /Test delivery/});
    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect(second.getAttribute('aria-expanded')).toBe('false');
    expect(second.className).toContain('aria-expanded:bg-[color-mix');
    expect(second.className.split(' ')).toContain('group-data-[variant=default]/accordion:hover:no-underline');
    expect(second.className.split(' ')).not.toContain('group-data-[variant=default]/accordion:hover:underline');
    const back = screen.getByRole('link', {name: /Back to bio/i});
    expect(back.className.split(' ')).not.toContain('hover:underline');
    expect(back.className).toContain('focus-visible:outline-[var(--biolink-focus)]');
    expect(second.closest('[data-slot="accordion-item"]')?.className).toContain('rounded-card-sm');
    await user.click(second);
    expect(second.getAttribute('aria-expanded')).toBe('true');
    expect(await curriculum.findByText('Send a test order')).toBeTruthy();
    expect(curriculum.queryByText('3 lessons')).toBeNull();
    expect(get).toHaveBeenCalledWith('/api/v1/public/courses/4/curriculum');
  });

  it('puts the course cover before the title and expands the complete outcomes list', async () => {
    get.mockResolvedValue({data: {chapters: []}});
    const user = userEvent.setup();
    renderCourse({
      product: {
        ...course,
        cover: {url: '/course.png'},
        description: '<p>Plan a product.</p><p>Test delivery with a buyer.</p>',
        learning_outcomes: [
          'Define an offer',
          'Create a file',
          'Set a price',
          'Test delivery',
          'Improve the offer',
        ],
      },
    });

    const cover = screen.getByRole('img', {name: course.title});
    const title = screen.getByRole('heading', {level: 1});
    expect(
      cover.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText(/Plan a product/).textContent).toBe(
      'Plan a product.\nTest delivery with a buyer.',
    );
    const expand = screen.getByRole('button', {name: 'Show all'});
    const list = document.getElementById(
      expand.getAttribute('aria-controls')!,
    )!;
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    await user.click(expand);
    expect(expand.getAttribute('aria-expanded')).toBe('true');
    expect(within(list).getByText('Improve the offer')).toBeTruthy();
    await user.click(screen.getByRole('button', {name: 'Show less'}));
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
  });

  it('can retry a curriculum request and show the empty course state', async () => {
    get
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce({data: {chapters: []}});
    const user = userEvent.setup();
    renderCourse();

    await user.click(screen.getByRole('tab', {name: 'Curriculum'}));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'We could not load the course curriculum.',
    );
    await user.click(screen.getByRole('button', {name: 'Try again'}));
    expect(
      await screen.findByText('No chapters have been published yet.'),
    ).toBeTruthy();
    expect(get).toHaveBeenCalledTimes(2);
  });
});

test('creator preview renders the real buyer layout without checkout, reviews, or public curriculum requests', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter><PublicDigitalProductPage
    previewOnly previewCurriculum={chapters}
    data={{biolink: {id: 1, name: 'Demo store'}, product: {...course, payment_mode: 'chapa', price_cents: 10000},
      reviews_enabled: true, back_url: 'https://public.example.test'}}
  /></MemoryRouter>);
  expect(screen.getByRole('button', {name: 'Buy now'})).toHaveProperty('disabled', true);
  expect(screen.queryByRole('tab', {name: 'Reviews'})).toBeNull();
  expect(screen.queryByRole('link', {name: 'Back to bio'})).toBeNull();
  await user.click(screen.getByRole('tab', {name: 'Curriculum'}));
  expect(screen.getByText('Find a buyer')).toBeTruthy();
  expect(get).not.toHaveBeenCalled();
});
