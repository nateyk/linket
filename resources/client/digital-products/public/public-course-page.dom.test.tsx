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
    expect(screen.getByRole('tablist').getAttribute('data-variant')).toBe(
      'line',
    );

    await user.click(screen.getByRole('tab', {name: 'Curriculum'}));
    const curriculum = within(screen.getByRole('tabpanel'));
    expect(await curriculum.findByText('Find a buyer')).toBeTruthy();
    expect(curriculum.getByText('15 min')).toBeTruthy();
    await user.click(curriculum.getByRole('button', {name: /Test delivery/}));
    expect(await curriculum.findByText('Send a test order')).toBeTruthy();
    expect(curriculum.queryByText('3 lessons')).toBeNull();
    expect(get).toHaveBeenCalledWith('/api/v1/public/courses/4/curriculum');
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
