/** @vitest-environment jsdom */
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {AxiosError} from 'axios';
import type {ReactNode} from 'react';
import {MemoryRouter} from 'react-router';
import {afterEach, expect, test, vi} from 'vitest';
import {MyPortalLibrary} from './my-portal-library';

// Base UI checks for pending viewport animations when the order menu opens.
if (typeof Element.prototype.getAnimations !== 'function') {
  Element.prototype.getAnimations = () => [];
}

const {get, post} = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));

vi.mock('@common/http/query-client', () => ({apiClient: {get, post}}));
vi.mock('@common/auth/use-auth', () => ({
  auth: {user: {name: 'Buyer'}, isLoggedIn: true},
}));
vi.mock('@ui/i18n/formatted-date', () => ({
  FormattedDate: ({date}: {date: string}) => <>{date}</>,
}));
vi.mock('./my-portal-sidebar', () => ({PortalSidebar: () => null}));
vi.mock('./portal-library-layout', () => ({
  PortalLibraryLayout: ({children}: {children: ReactNode}) => <>{children}</>,
}));
vi.mock('./portal-section-layout', () => ({
  PortalSectionLayout: ({children}: {children: ReactNode}) => <>{children}</>,
}));
vi.mock('./portal-settings-panel', () => ({PortalSettingsPanel: () => null}));
vi.mock('./portal-review-dialog', () => ({PortalReviewDialog: () => null}));
vi.mock('./portal-recovery', () => ({RecoveryRequest: () => null}));

const accountCourse = {
  course_id: 1,
  title: 'Existing course',
  total_lessons: 5,
  percent: 20,
  lessons_done: 1,
  next_lesson_id: 12,
};

const purchasedCourse = {
  course_id: 2,
  title: 'Free demo course',
  total_lessons: 6,
  percent: 0,
  next_lesson_id: 21,
};

const purchasedOrder = {
  id: 'free-order',
  product_title: purchasedCourse.title,
  product_type: 'course',
  course_id: purchasedCourse.course_id,
  currency: 'ETB',
  gross_amount_cents: 0,
  paid_at: '2026-12-07T00:00:00Z',
  review: null,
};

function renderPortal(section: string) {
  window.history.replaceState({}, '', '/account/purchases?section=' + section);
  return render(
    <MemoryRouter initialEntries={[`/account/purchases?section=${section}`]}>
      <MyPortalLibrary mode="auth" account />
    </MemoryRouter>,
  );
}

afterEach(() => { get.mockReset(); post.mockReset(); vi.unstubAllGlobals(); window.history.replaceState({}, '', '/'); });

test('shows verified purchases beside account courses without replacing account progress', async () => {
  get.mockResolvedValue({data: {orders: [purchasedOrder], courses: [accountCourse, purchasedCourse]}});

  renderPortal('courses');

  const courses = await screen.findAllByRole('article');
  expect(courses).toHaveLength(2);
  expect(get).toHaveBeenCalledWith('/api/v1/account/purchases/library', expect.any(Object));
  expect(get).toHaveBeenCalledTimes(1);
  expect(
    within(courses[0])
      .getByRole('link', {name: accountCourse.title})
      .getAttribute('href'),
  ).toBe('/account/purchases/courses/1');
  expect(
    within(courses[0])
      .getByRole('link', {name: 'Continue'})
      .getAttribute('href'),
  ).toBe('/account/purchases/courses/1/lessons/12');
  expect(
    within(courses[1])
      .getByRole('link', {name: 'Start course'})
      .getAttribute('href'),
  ).toBe('/account/purchases/courses/2/lessons/21');

  const inProgress = screen.getByRole('tab', {name: 'In progress'});
  fireEvent.click(inProgress);
  expect(inProgress.getAttribute('aria-selected')).toBe('true');
  expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(screen.queryByText(purchasedCourse.title)).toBeNull();

  fireEvent.click(screen.getByRole('tab', {name: 'All'}));
  expect(screen.getAllByRole('article')).toHaveLength(2);
});

test.each(['overview', 'orders'])(
  'links the paid course from the %s order table',
  async section => {
    get.mockImplementation(async (url: string) =>
      url === '/api/v1/my-courses'
        ? {data: {data: []}}
        : {data: {orders: [purchasedOrder], courses: [purchasedCourse]}},
    );

    renderPortal(section);

    const orderRow = await screen.findByRole('row', {name: /Free demo course/});
    expect(
      within(orderRow)
        .getByRole('link', {name: 'Open course'})
        .getAttribute('href'),
    ).toBe('/account/purchases/courses/2');
  },
);

test('keeps secondary purchase actions in the order menu', async () => {
  get.mockImplementation(async (url: string) =>
    url === '/api/v1/my-courses'
      ? {data: {data: []}}
      : {data: {orders: [purchasedOrder], courses: [purchasedCourse]}},
  );
  renderPortal('orders');

  const menu = await screen.findByRole('button', {
    name: 'Order actions for Free demo course',
  });
  expect(screen.queryByRole('menuitem', {name: 'Resend receipt'})).toBeNull();
  fireEvent.keyDown(menu, {key: 'ArrowDown'});
  for (const name of ['Review', 'Resend receipt', 'Report', 'Copy order reference']) {
    expect(await screen.findByRole('menuitem', {name})).toBeTruthy();
  }
});

test('does not fall back to a guest cookie when account access is denied', async () => {
  const error = new AxiosError('Purchase email not verified');
  error.response = {status: 403, data: {}} as NonNullable<
    AxiosError['response']
  >;
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/my-courses') {
      return {data: {data: [accountCourse]}};
    }
    throw error;
  });

  renderPortal('courses');

  expect(
    await screen.findByRole('link', {name: 'Verify account email'}),
  ).toBeTruthy();
  expect(screen.queryByRole('link', {name: 'Continue'})).toBeNull();
  expect(get).toHaveBeenCalledWith('/api/v1/account/purchases/library', expect.any(Object));
  expect(get).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(purchasedCourse.title)).toBeNull();
});

test('does not imply an empty purchases library while email verification is pending', async () => {
  const error = new AxiosError('Purchase email not verified');
  error.response = {status: 403, data: {}} as NonNullable<
    AxiosError['response']
  >;
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/my-courses') return {data: {data: [accountCourse]}};
    throw error;
  });

  renderPortal('overview');

  expect(
    await screen.findByRole('link', {name: 'Verify account email'}),
  ).toBeTruthy();
  expect(screen.getByText('Verify your account email')).toBeTruthy();
  expect(screen.queryByText('Recent orders')).toBeNull();
  expect(screen.queryByText('No files yet')).toBeNull();
  expect(screen.queryByText('No tracks yet')).toBeNull();
});

test('buyer with no purchases sees a real empty order history, not demo products', async () => {
  get.mockResolvedValue({data: {courses: [], orders: []}});
  renderPortal('orders');
  expect(await screen.findByText('No orders yet')).toBeTruthy();
  expect(screen.queryByText('Sample library layout')).toBeNull();
  expect(get).toHaveBeenCalledTimes(1);
});

test('shows all order states and hides paid actions from unsettled orders', async () => {
  const states = ['pending', 'verifying', 'failed', 'cancelled', 'refunded', 'manual_review', 'completed', 'unexpected'];
  const labels = ['Pending', 'Verifying', 'Failed', 'Cancelled', 'Refunded', 'Under review', 'Paid', 'Unavailable'];
  get.mockResolvedValue({data: {courses: [], orders: states.map((status, i) => ({
    ...purchasedOrder,
    id: 'state-' + i,
    product_title: 'Order ' + i,
    course_id: null,
    status,
    paid_at: status === 'completed' ? purchasedOrder.paid_at : null,
    receipt_url: status === 'completed' ? '/account/purchases/orders/123/receipt' : null,
  }))}});
  renderPortal('orders');
  await screen.findByText('Order 0');
  for (const [i, label] of labels.entries()) {
    const row = screen.getByText('Order ' + i).closest('tr')!;
    expect(within(row).getAllByText(label).length).toBeGreaterThan(0);
  }
  fireEvent.click(screen.getByRole('button', {name: 'Order actions for Order 0'}));
  expect(await screen.findByText('Report')).toBeTruthy();
  expect(screen.queryByText('Resend receipt')).toBeNull();
  expect(screen.queryByText('Download receipt')).toBeNull();
  expect(screen.queryByText('Review')).toBeNull();
});

test('retry after a failed library request reloads account data without a guest fallback', async () => {
  get.mockRejectedValueOnce(new AxiosError('Unavailable')).mockResolvedValueOnce({data: {courses: [], orders: []}});
  renderPortal('orders');
  expect(await screen.findByText('Purchases unavailable')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', {name: 'Try again'}));
  expect(await screen.findByText('No orders yet')).toBeTruthy();
  expect(get).toHaveBeenCalledTimes(2);
  for (const [url] of get.mock.calls) expect(url).toBe('/api/v1/account/purchases/library');
});

test('receipt resend uses the authenticated API and refreshes the library', async () => {
  get.mockResolvedValue({data: {courses: [], orders: [{...purchasedOrder, status: 'completed'}]}});
  post.mockResolvedValue({data: {message: 'queued'}, status: 200});
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response()));
  renderPortal('orders');
  fireEvent.keyDown(await screen.findByRole('button', {name: 'Order actions for Free demo course'}), {key: 'ArrowDown'});
  fireEvent.click(await screen.findByRole('menuitem', {name: 'Resend receipt'}));
  await waitFor(() => expect(post).toHaveBeenCalledWith('/api/v1/account/purchases/free-order/resend-receipt', {}, expect.any(Object)));
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
});
