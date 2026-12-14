/** @vitest-environment jsdom */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {expect, test, vi} from 'vitest';
import {
  PortalOrdersTable,
  type PortalOrdersTableOrder,
} from './portal-orders-table';

const copy = vi.hoisted(() => vi.fn(() => true));
vi.mock('copy-to-clipboard', () => ({default: copy}));
vi.mock('@ui/i18n/formatted-date', () => ({
  FormattedDate: ({date}: {date: string}) => <>{date}</>,
}));

if (typeof Element.prototype.getAnimations !== 'function') {
  Element.prototype.getAnimations = () => [];
}

const course: PortalOrdersTableOrder = {
  id: 'course-order',
  product_title: 'Design course',
  product_type: 'course',
  course_id: 12,
  currency: 'ETB',
  gross_amount_cents: 5200,
  paid_at: '2026-12-07T12:00:00Z',
  review: null,
};
const audio = {
  ...course,
  id: 'audio-order',
  product_title: 'Audio lesson',
  product_type: 'audio',
  course_id: null,
  paid_at: null,
  review: {stars: 5, title: null, review: null},
};
const download = {
  ...audio,
  id: 'file-order',
  product_title: 'Demo guide',
  product_type: 'download',
  is_demo: true,
};
const unnamed = {
  ...audio,
  id: 'unnamed-order',
  product_title: null,
  product_type: null,
};

async function openMenu(name: string) {
  fireEvent.keyDown(
    screen.getByRole('button', {name: `Order actions for ${name}`}),
    {
      key: 'ArrowDown',
    },
  );
  return within(await screen.findByRole('menu'));
}

test('renders order types, links a course, and routes review, receipt and report to the selected order', async () => {
  const onResend = vi.fn().mockResolvedValue(undefined);
  const onReview = vi.fn();
  const {rerender} = render(
    <MemoryRouter>
      <PortalOrdersTable
        orders={[course, audio, download, unnamed]}
        onResend={onResend}
        onReview={onReview}
      />
    </MemoryRouter>,
  );
  const table = screen.getByRole('table', {name: 'Order history'});
  expect(
    within(table).getByRole('link', {name: 'Open course'}).getAttribute('href'),
  ).toBe('/myportal/courses/12');
  expect(within(table).getByText('Audio')).toBeTruthy();
  expect(within(table).getByText('Files')).toBeTruthy();
  const unnamedRow = within(table).getByRole('button', {name: 'Order actions for unnamed-order'}).closest('tr')!;
  expect(within(unnamedRow).getAllByText('Purchase')).toHaveLength(2);
  expect(within(unnamedRow).getByText('—')).toBeTruthy();

  fireEvent.click(
    (await openMenu('Design course')).getByRole('menuitem', {name: 'Review'}),
  );
  expect(onReview).toHaveBeenLastCalledWith(course);
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

  fireEvent.click(
    (await openMenu('Audio lesson')).getByRole('menuitem', {
      name: 'Edit review',
    }),
  );
  expect(onReview).toHaveBeenLastCalledWith(audio);
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

  fireEvent.click(
    (await openMenu('Audio lesson')).getByRole('menuitem', {name: 'Resend receipt'}),
  );
  expect(onResend).toHaveBeenCalledWith(audio);
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

  fireEvent.click(
    (await openMenu('Design course')).getByRole('menuitem', {name: 'Report'}),
  );
  const dialog = await screen.findByRole('dialog', {
    name: 'Report a payment problem',
  });
  expect(within(dialog).getByText('Design course')).toBeTruthy();
  fireEvent.keyDown(dialog, {key: 'Escape'});
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

  const demo = await openMenu('Demo guide');
  expect(demo.queryByRole('menuitem', {name: /review|report/i})).toBeNull();
  fireEvent.click(demo.getByRole('menuitem', {name: 'Copy order reference'}));
  expect(copy).toHaveBeenCalledWith(download.id);
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

  rerender(
    <MemoryRouter>
      <PortalOrdersTable
        orders={[audio]}
        busy="receipt-audio-order"
        onResend={onResend}
      />
    </MemoryRouter>,
  );
  const busyMenu = await openMenu('Audio lesson');
  expect(
    busyMenu
      .getByRole('menuitem', {name: 'Resend receipt'})
      .getAttribute('aria-disabled'),
  ).toBe('true');
  expect(busyMenu.queryByRole('menuitem', {name: /review/i})).toBeNull();
});

test('distinguishes repeated products by order reference', () => {
  render(
    <MemoryRouter>
      <PortalOrdersTable
        orders={[{...audio, id: 'order-11111111'}, {...audio, id: 'order-22222222'}]}
        onResend={vi.fn()}
      />
    </MemoryRouter>,
  );
  for (const ref of ['11111111', '22222222']) {
    expect(screen.getByText(`#${ref}`)).toBeTruthy();
    expect(screen.getByRole('button', {name: `Order actions for Audio lesson #${ref}`})).toBeTruthy();
  }
});
