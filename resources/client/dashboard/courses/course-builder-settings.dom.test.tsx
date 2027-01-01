/** @vitest-environment jsdom */
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createMemoryRouter, RouterProvider} from 'react-router';
import {afterEach, beforeAll, beforeEach, expect, test, vi} from 'vitest';
import {Component} from './course-builder-page';

const {get, put} = vi.hoisted(() => ({get: vi.fn(), put: vi.fn()}));

beforeAll(() => {
  HTMLElement.prototype.getAnimations = () => [];
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  Range.prototype.getClientRects = () =>
    Object.assign([] as DOMRect[], {item: () => null});
});

vi.mock('@common/http/query-client', async importOriginal => {
  const original =
    await importOriginal<typeof import('@common/http/query-client')>();
  return {...original, apiClient: {...original.apiClient, get, put}};
});

const course = {
  id: 4,
  digital_product_id: 44,
  require_sequential_completion: false,
  product: {
    id: 44,
    title: 'Coffee course',
    description: '<p>Learn how to roast coffee.</p>',
    seo_title: 'Saved search title',
    seo_description: null,
    seo_noindex: false,
    price_cents: 2000,
    currency: 'ETB',
    status: 'draft',
    biolink_ids: [7],
  },
  chapters: [
    {
      id: 8,
      title: 'Chapter 1',
      lessons: [
        {
          id: 12,
          title: 'First lesson',
          status: 'published',
          content_type: 'readable',
        },
      ],
    },
  ],
};

function mount() {
  const router = createMemoryRouter(
    [{path: '/dashboard/items/:productId/course', element: <Component />}],
    {initialEntries: ['/dashboard/items/44/course']},
  );

  render(
    <QueryClientProvider client={new QueryClient()}>
      <DashboardLayoutContextProvider name="course-test">
        {() => <RouterProvider router={router} />}
      </DashboardLayoutContextProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  get.mockReset();
  put.mockReset();
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/items/44/course-builder') return {data: {data: course}};
    if (url.startsWith('/api/v1/biolinks')) {
      return {
        data: {
          data: [
            {id: 7, name: 'Coffee Studio', short_url: 'https://link.et/coffee'},
          ],
        },
      };
    }
    return {data: {data: null}};
  });
});

afterEach(cleanup);

test('saves course SEO inline, keeps other edits, and sends only SEO fields', async () => {
  put.mockImplementation(async (_url, fields) => ({
    data: {data: {...course, product: {...course.product, ...fields}}},
  }));
  const user = userEvent.setup();
  mount();

  await screen.findByRole('tab', {name: 'Curriculum'});
  const lessonTitle = screen.getByPlaceholderText('Lesson title');
  fireEvent.change(lessonTitle, {target: {value: 'Unsaved lesson title'}});

  await user.click(screen.getByRole('tab', {name: 'Course settings'}));
  const settings = screen.getByRole('tabpanel', {name: 'Course settings'});
  // P1-G: the label now carries a red `*` (aria-hidden), so query by the
  // input's accessible name, which is still exactly "Course title".
  fireEvent.change(within(settings).getByRole('textbox', {name: 'Course title'}), {
    target: {value: 'Unsaved course name'},
  });

  await user.click(screen.getByRole('tab', {name: 'SEO'}));
  const search = within(
    screen.getByRole('tabpanel', {name: 'SEO'}),
  );
  const title = search.getByRole('textbox', {
    name: 'Search title',
  }) as HTMLInputElement;
  expect(title.value).toBe('Saved search title');
  expect(
    await search.findByText('https://link.et/coffee/products/44'),
  ).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();

  fireEvent.change(title, {target: {value: ''}});
  fireEvent.change(search.getByRole('textbox', {name: 'Search description'}), {
    target: {value: 'A clearer summary'},
  });
  await user.click(
    search.getByRole('switch', {name: 'Hide this page from search engines'}),
  );
  await user.click(search.getByRole('button', {name: 'Save changes'}));

  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('/api/v1/courses/4', {
      seo_title: null,
      seo_description: 'A clearer summary',
      seo_noindex: true,
    }),
  );
  await waitFor(() =>
    expect(
      (search.getByRole('button', {name: 'Save changes'}) as HTMLButtonElement)
        .disabled,
    ).toBe(true),
  );

  await user.click(screen.getByRole('tab', {name: 'Course settings'}));
  expect(
    (within(settings).getByRole('textbox', {name: 'Course title'}) as HTMLInputElement).value,
  ).toBe('Unsaved course name');
  await user.click(screen.getByRole('tab', {name: 'Curriculum'}));
  expect(
    (screen.getByPlaceholderText('Lesson title') as HTMLInputElement).value,
  ).toBe('Unsaved lesson title');
});

test('leaves rejected SEO changes in the panel for correction', async () => {
  put.mockRejectedValue({
    isAxiosError: true,
    response: {
      status: 422,
      data: {errors: {seo_title: ['Use a different title.']}},
    },
  });
  const user = userEvent.setup();
  mount();
  await user.click(
    await screen.findByRole('tab', {name: 'SEO'}),
  );

  const search = within(
    screen.getByRole('tabpanel', {name: 'SEO'}),
  );
  const title = search.getByRole('textbox', {
    name: 'Search title',
  }) as HTMLInputElement;
  fireEvent.change(title, {target: {value: 'My draft title'}});
  await user.click(search.getByRole('button', {name: 'Save changes'}));

  expect(await search.findByText('Use a different title.')).toBeTruthy();
  expect(title.value).toBe('My draft title');
});

// P1-A: a 403 means the course belongs to another account or workspace —
// the builder previously had no retry at all, and the raw axios string
// explained nothing.
test('a 403 on the course load names the ownership problem and offers a retry', async () => {
  get.mockImplementationOnce(async () => {
    throw {
      isAxiosError: true,
      response: {status: 403, data: {message: 'Forbidden'}},
    };
  });
  const user = userEvent.setup();
  mount();

  expect(
    await screen.findByText('This course belongs to another account or workspace'),
  ).toBeTruthy();
  expect(screen.queryByText(/Request failed with status code 403/)).toBeNull();
  expect(screen.getByRole('link', {name: 'Open My Products'})).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Switch account'})).toBeTruthy();

  // Retry re-runs the load and recovers on the base mock.
  await user.click(screen.getByRole('button', {name: 'Retry loading course'}));
  await screen.findByRole('tab', {name: 'Curriculum'});
  expect(
    screen.queryByText('This course belongs to another account or workspace'),
  ).toBeNull();
});

test('preview changes uses unsaved settings and returns focus without saving', async () => {
  const user = userEvent.setup();
  mount();
  await user.click(await screen.findByRole('tab', {name: 'Course settings'}));
  const settings = screen.getByRole('tabpanel', {name: 'Course settings'});
  fireEvent.change(within(settings).getByRole('textbox', {name: 'Course title'}), {target: {value: 'Private course settings draft'}});
  const preview = within(settings).getByRole('button', {name: 'Preview changes'});
  await user.click(preview);
  const dialog = screen.getByRole('dialog', {name: 'Customer preview'});
  expect(await within(dialog).findByRole('heading', {name: 'Private course settings draft'}, {timeout: 10000})).toBeTruthy();
  expect(put).not.toHaveBeenCalled();
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Customer preview'})).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(preview));
  expect(within(settings).getByRole('textbox', {name: 'Course title'})).toHaveProperty('value', 'Private course settings draft');
});

// A transient failure must not permanently trap the user behind the initial
// error. The recovered load uses the direct product-keyed curriculum endpoint.
test('shows an accessible transient error and retries in a single request', async () => {
  get.mockRejectedValueOnce({isAxiosError: true, response: {status: 503}});
  const user = userEvent.setup();
  mount();
  expect((await screen.findByRole('alert')).textContent).toContain('Could not open course');
  const retry = screen.getByRole('button', {name: 'Retry loading course'});
  await user.click(retry);
  await screen.findByRole('tab', {name: 'Curriculum'});
  expect(screen.queryByText('Could not open course')).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', {name: 'Curriculum'})));
  const requests = get.mock.calls.filter(([url]) => url.includes('/items/44') || url === '/api/v1/courses/4');
  expect(requests.map(([url]) => url)).toEqual([
    '/api/v1/items/44/course-builder',
    '/api/v1/items/44/course-builder',
  ]);
});
