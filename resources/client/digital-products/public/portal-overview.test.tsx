/**
 * @vitest-environment jsdom
 */
import {fireEvent, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {describe, expect, test, vi} from 'vitest';
import {PortalOverview} from './portal-overview';
import type {PortalCourse} from './my-portal-library-ui';

const inProgress: PortalCourse = {
  course_id: 1,
  title: 'Advanced AI Applications',
  total_lessons: 24,
  percent: 63,
  next_lesson_id: 16,
};

const orders = [
  {
    id: 'ORD-1',
    product_title: 'Midnight Signals',
    product_type: 'audio',
    currency: 'etb',
    gross_amount_cents: 1900,
    paid_at: '2026-10-18T00:00:00Z',
  },
];

describe('PortalOverview', () => {
  test('shows library shortcuts when there is no course to resume', () => {
    const onNavigate = vi.fn();
    render(
      <MemoryRouter>
        <PortalOverview
          firstName="Abel"
          courses={[]}
          orders={[]}
          onNavigate={onNavigate}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByText('Continue learning')).toBeNull();
    expect(screen.getByText('Welcome back, Abel')).toBeTruthy();
    for (const [label, section] of [
      ['My courses', 'courses'],
      ['Downloads', 'downloads'],
      ['Audio library', 'audio'],
    ]) {
      fireEvent.click(screen.getByRole('button', {name: label}));
      expect(onNavigate).toHaveBeenCalledWith(section);
    }
  });

  test('prioritizes the resume action and recent orders', () => {
    const onNavigate = vi.fn();
    render(
      <MemoryRouter>
        <PortalOverview
          firstName="Abel"
          courses={[inProgress]}
          orders={orders}
          onNavigate={onNavigate}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Continue learning')).toBeTruthy();
    expect(screen.getByText('Advanced AI Applications')).toBeTruthy();

    expect(
      screen.getByRole('link', {name: 'Resume lesson'}).getAttribute('href'),
    ).toBe('/myportal/courses/1/lessons/16');
    expect(screen.queryByRole('button', {name: 'My courses'})).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'View all'}));
    expect(onNavigate).toHaveBeenCalledWith('orders');
  });
});
