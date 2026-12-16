/**
 * @vitest-environment jsdom
 */
import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, describe, expect, test, vi} from 'vitest';
import {PortalOverview} from './portal-overview';
import {PortalCourseFilters, type PortalCourse, type CourseFilter} from './my-portal-library-ui';
import {useState} from 'react';

afterEach(cleanup);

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
  test('shows zero-count library cards when there is no course to resume', () => {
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
      ['Orders', 'orders'],
    ]) {
      const card = screen.getByRole('button', {name: new RegExp(`^${label} 0/**
 * @vitest-environment jsdom
 */
import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, describe, expect, test, vi} from 'vitest';
import {PortalOverview} from './portal-overview';
import {PortalCourseFilters, type PortalCourse, type CourseFilter} from './my-portal-library-ui';
import {useState} from 'react';

afterEach(cleanup);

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
  test('shows zero-count library cards when there is no course to resume', () => {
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
      ['Orders', 'orders'],
    ]) {
      )});
      fireEvent.click(card);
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
    expect(screen.getByRole('button', {name: /My courses 1/})).toBeTruthy();
    expect(screen.getByRole('button', {name: /Audio library 1/})).toBeTruthy();
    expect(screen.getByRole('button', {name: /Downloads 0/})).toBeTruthy();
    expect(screen.getByRole('button', {name: /Orders 1/})).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'View all'}));
    expect(onNavigate).toHaveBeenCalledWith('orders');
  });
});

test('shows unavailable counts instead of false zeros before purchase verification', () => {
  render(
    <MemoryRouter>
      <PortalOverview
        firstName="Abel"
        courses={[inProgress]}
        orders={[]}
        purchasesProblem="verification"
        onNavigate={vi.fn()}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole('button', {name: /My courses 1 Account courses/})).toBeTruthy();
  for (const label of ['Downloads', 'Audio library', 'Orders']) {
    const card = screen.getByRole('button', {name: new RegExp(label)});
    expect(within(card).getByText('Unavailable')).toBeTruthy();
    expect(within(card).queryByText('0')).toBeNull();
  }
  expect(screen.queryByText('Recent orders')).toBeNull();
});

test('uses shared tabs with selected state and a matching course panel', () => {
  function Fixture() {
    const [value, setValue] = useState<CourseFilter>('all');
    return (
      <PortalCourseFilters value={value} onChange={setValue}>
        <div>{value} results</div>
      </PortalCourseFilters>
    );
  }
  render(<Fixture />);
  expect(screen.getByRole('tab', {name: 'All'}).getAttribute('aria-selected')).toBe('true');
  fireEvent.click(screen.getByRole('tab', {name: 'Completed'}));
  expect(screen.getByRole('tab', {name: 'Completed'}).getAttribute('aria-selected')).toBe('true');
  expect(within(screen.getByRole('tabpanel')).getByText('completed results')).toBeTruthy();
});
