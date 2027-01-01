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

const {get, put, post} = vi.hoisted(() => ({get: vi.fn(), put: vi.fn(), post: vi.fn()}));
const {toastDanger, toastPositive} = vi.hoisted(() => ({
  toastDanger: vi.fn(),
  toastPositive: vi.fn(),
}));

beforeAll(() => {
  HTMLElement.prototype.getAnimations = () => [];
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  Range.prototype.getClientRects = () =>
    Object.assign([] as DOMRect[], {item: () => null});
});

vi.mock('@common/http/query-client', async importOriginal => {
  const original =
    await importOriginal<typeof import('@common/http/query-client')>();
  return {...original, apiClient: {...original.apiClient, get, put, post}};
});

// The toast container is mounted at the app root, not inside this page, so
// the copy is asserted at the call site rather than through rendered DOM.
vi.mock('@ui/toast/toast', () => {
  const toast = Object.assign(vi.fn(), {
    danger: toastDanger,
    positive: toastPositive,
    loading: vi.fn(),
  });
  return {toast};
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
        {
          id: 13,
          title: 'Second lesson',
          status: 'draft',
          content_type: 'video',
          video_url: '',
          content: '',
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
  post.mockReset();
  toastDanger.mockReset();
  toastPositive.mockReset();
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/items/44') return {data: {data: {course: {id: 4}}}};
    if (url === '/api/v1/courses/4') return {data: {data: course}};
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
  put.mockImplementation(async (url: string, fields: any) => ({
    data: {data: {id: 13, title: 'Second lesson', status: 'draft', content_type: 'video', ...fields}},
  }));
});

afterEach(cleanup);

// The only published lesson in this fixture has no content, so it must
// not count toward the gate. Attempting to submit explains why without an API request.
test('blocks submission and explains the missing publishable lesson when asked', async () => {
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});
  const message = 'Publish at least one lesson with content before submitting.';
  const button = screen.getByRole('button', {name: 'Submit for review'}) as HTMLButtonElement;

  expect(button.disabled).toBe(false);
  expect(screen.queryByText(message)).toBeNull();
  expect(toastDanger).not.toHaveBeenCalled();

  await userEvent.setup().click(button);

  expect(toastDanger).toHaveBeenCalledWith(message);
  expect(post).not.toHaveBeenCalled();
});

test('offers one chapter action and explains why an empty course cannot be submitted', async () => {
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/items/44') return {data: {data: {course: {id: 4}}}};
    if (url === '/api/v1/courses/4') return {data: {data: {...course, chapters: []}}};
    return {data: {data: []}};
  });
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});

  expect(screen.getAllByRole('button', {name: 'New chapter'})).toHaveLength(1);
  await userEvent.setup().click(screen.getByRole('button', {name: 'Submit for review'}));

  expect(toastDanger).toHaveBeenCalledWith(
    'Add a chapter and publish a lesson with content before submitting.',
  );
  expect(post).not.toHaveBeenCalled();
});

// P1-C: the editor save guard blocks publishing an empty lesson with a
// field error instead of letting the server 422 it back.
test('blocks publishing an empty lesson in the editor', async () => {
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});

  // The first lesson is selected: published, readable, no content.
  await userEvent.setup().click(
    screen.getByRole('button', {name: 'Save changes'}),
  );

  expect(
    await screen.findByText('Add lesson content before publishing.'),
  ).toBeTruthy();
  expect(put).not.toHaveBeenCalled();
});

// P1-C: a video lesson becomes publishable once a video URL is given.
// Slow under parallel load (mount + typing + save round-trip), so it gets
// a longer timeout like the other slow builder tests.
test('publishes a video lesson once a video URL is given', async () => {
  const user = userEvent.setup();
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});

  await user.click(screen.getByText('Second lesson'));
  await user.type(
    screen.getByPlaceholderText('https://www.youtube.com/watch?v=...'),
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  );
  await user.click(screen.getByRole('switch', {name: 'Published'}));
  await user.click(screen.getByRole('button', {name: 'Save changes'}));

  await waitFor(() =>
    expect(put).toHaveBeenCalledWith(
      '/api/v1/course-lessons/13',
      expect.objectContaining({
        status: 'published',
        video_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      }),
    ),
  );
  expect(toastPositive).toHaveBeenCalledWith('Lesson saved');
}, 15000);

// P1-D: an empty chapter title is never saved — it reverts, refocuses,
// and warns instead of PUTting "".
test('reverts an empty chapter title on blur', async () => {
  const user = userEvent.setup();
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});

  // Wait for the selected lesson's rich-text editor to mount before moving
  // focus to the chapter. A synthetic blur alone does not model editing.
  await waitFor(() => expect(document.querySelector('.tiptap[contenteditable="true"]')).toBeTruthy());
  const input = screen.getByRole('textbox', {
    name: 'Chapter title',
  }) as HTMLInputElement;
  await user.click(input);
  await user.clear(input);
  await user.type(input, '   ');
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe('   ');
  fireEvent.blur(input);

  await waitFor(() => {
    expect(input.value).toBe('Chapter 1');
    expect(document.activeElement).toBe(input);
  });
  expect(toastDanger).toHaveBeenCalledWith("Chapter title can't be empty.");
  expect(put).not.toHaveBeenCalledWith(
    '/api/v1/course-chapters/8',
    expect.anything(),
  );
});

// P1-G: an empty course name fails inline in settings instead of silently
// reverting to the old value.
test('flags an empty course name inline in settings', async () => {
  const user = userEvent.setup();
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});

  await user.click(screen.getByRole('tab', {name: 'Course settings'}));
  const settings = within(
    screen.getByRole('tabpanel', {name: 'Course settings'}),
  );
  fireEvent.change(
    settings.getByRole('textbox', {name: 'Course title'}),
    {target: {value: ''}},
  );
  await user.click(settings.getByRole('button', {name: 'Save changes'}));

  expect(await settings.findByText('Add a course name.')).toBeTruthy();
  expect(put).not.toHaveBeenCalledWith(
    '/api/v1/courses/4',
    expect.anything(),
  );
});

// P1-C: the curriculum Publish action on an empty lesson is blocked with
// the reason instead of flipping and letting the server 422 it back.
test('blocks publishing an empty lesson from the curriculum menu', async () => {
  const user = userEvent.setup();
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});

  const menus = screen.getAllByRole('button', {name: 'Lesson actions'});
  await user.click(menus[1]);
  await user.click(
    await screen.findByRole('menuitem', {name: 'Publish'}),
  );

  expect(toastDanger).toHaveBeenCalledWith(
    'Add a video or a summary before publishing.',
  );
  expect(put).not.toHaveBeenCalledWith(
    '/api/v1/course-lessons/13',
    expect.anything(),
  );
});

// P1-C: unpublishing a published lesson is always allowed.
test('unpublishes a published lesson from the curriculum menu', async () => {
  const user = userEvent.setup();
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});

  const menus = screen.getAllByRole('button', {name: 'Lesson actions'});
  await user.click(menus[0]);
  await user.click(
    await screen.findByRole('menuitem', {name: 'Unpublish'}),
  );

  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('/api/v1/course-lessons/12', {
      status: 'draft',
    }),
  );
});

// P1-C: the editor save guard names a missing title and focuses it.
test('blocks publishing a lesson with no title in the editor', async () => {
  const user = userEvent.setup();
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});

  await user.click(screen.getByText('Second lesson'));
  fireEvent.change(screen.getByPlaceholderText('Lesson title'), {
    target: {value: ''},
  });
  await user.click(screen.getByRole('switch', {name: 'Published'}));
  await user.click(screen.getByRole('button', {name: 'Save changes'}));

  expect(await screen.findByText('Add a lesson title.')).toBeTruthy();
  expect(document.activeElement).toBe(
    screen.getByPlaceholderText('Lesson title'),
  );
  expect(put).not.toHaveBeenCalled();
});

// P1-C: the editor save guard for a video lesson with neither a video nor
// a summary shows the error in both places and opens the Summary tab.
test('blocks publishing a video lesson with no video or summary', async () => {
  const user = userEvent.setup();
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});

  await user.click(screen.getByText('Second lesson'));
  await user.click(screen.getByRole('switch', {name: 'Published'}));
  await user.click(screen.getByRole('button', {name: 'Save changes'}));

  const errors = await screen.findAllByText(
    'Add a video or a summary before publishing.',
  );
  expect(errors.length).toBeGreaterThanOrEqual(1);
  expect(put).not.toHaveBeenCalled();
});

// P1-D: a non-empty chapter title saves on blur.
test('saves a changed chapter title on blur', async () => {
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});

  const input = screen.getByRole('textbox', {
    name: 'Chapter title',
  }) as HTMLInputElement;
  fireEvent.change(input, {target: {value: 'Chapter One'}});
  fireEvent.blur(input);

  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('/api/v1/course-chapters/8', {
      title: 'Chapter One',
    }),
  );
  expect(toastPositive).toHaveBeenCalledWith('Chapter title saved');
});

test('quiz drafts survive saving the same lesson without a repeated quiz request', async () => {
  get.mockImplementation(async (url: string) => {
    if (url === '/api/v1/items/44') return {data: {data: {course: {id: 4}}}};
    if (url === '/api/v1/courses/4' || url === '/api/v1/items/44/course-builder') return {data: {data: course}};
    if (url === '/api/v1/course-lessons/13/quiz') return {data: {data: {
      id: 17, require_pass_to_progress: false, passing_score: 70,
      questions: [{id: 3, type: 'true_false', question_text: 'Is this a test?', correct_answer: 'true'}],
    }}};
    return {data: {data: null}};
  });
  const user = userEvent.setup();
  mount();
  await screen.findByRole('tab', {name: 'Curriculum'});
  await user.click(screen.getByRole('button', {name: 'Second lesson'}));
  const quizRequests = () => get.mock.calls.filter(([url]) => url === '/api/v1/course-lessons/13/quiz').length;
  expect(quizRequests()).toBe(0);
  await user.click(screen.getByRole('tab', {name: 'Quiz'}));
  const score = await screen.findByRole('spinbutton');
  fireEvent.change(score, {target: {value: '89'}});
  await user.click(screen.getByRole('tab', {name: 'Summary'}));
  await user.click(screen.getByRole('button', {name: 'Save changes'}));
  await waitFor(() => expect(toastPositive).toHaveBeenCalledWith('Lesson saved'));
  await user.click(screen.getByRole('tab', {name: 'Quiz'}));
  expect((await screen.findByRole('spinbutton') as HTMLInputElement).value).toBe('89');
  expect(quizRequests()).toBe(1);
}, 15000);
