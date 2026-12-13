/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {Component as LessonPlayerPage} from './lesson-player-page';
import {CourseCurriculumList} from './course-curriculum-list';
import {apiClient} from '@common/http/query-client';

// Base UI's ScrollArea calls viewport.getAnimations(), which jsdom
// does not implement. Stubbed here only: it must NOT go into the
// shared test-dom-setup — other suites (product preview, service
// form) depend on Base UI dialog-close timing that changes once the
// method exists.
if (typeof Element.prototype.getAnimations !== 'function') {
  Element.prototype.getAnimations = () => [];
}

const api = vi.hoisted(() => ({
  lessons: {} as Record<number, any>,
  course: null as any,
}));

vi.mock('@app/digital-products/public/my-portal-api', () => ({
  fetchPortalLesson: vi.fn(
    (_courseId: string, lessonId: string) =>
      Promise.resolve({data: {data: api.lessons[Number(lessonId)]}}),
  ),
  fetchPortalCourseLearn: vi.fn(() =>
    Promise.resolve({data: {data: api.course}}),
  ),
  completePortalLesson: vi.fn(() => Promise.resolve({})),
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => <>{message}</>,
}));
vi.mock('@common/seo/static-page-title', () => ({
  StaticPageTitle: () => null,
}));
vi.mock('@common/http/query-client', () => ({
  apiClient: {
    get: vi.fn(() => Promise.resolve({data: {data: null}})),
    post: vi.fn(() => Promise.resolve({data: {data: null}})),
  },
}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({
    branding: {site_name: 'Linket', logo_dark: '', logo_light: ''},
  }),
}));
vi.mock('@ui/themes/use-is-dark-mode', () => ({useIsDarkMode: () => false}));
vi.mock('@ui/utils/hooks/use-media-query', () => ({useMediaQuery: () => true}));
vi.mock('@common/auth/use-auth', () => ({
  auth: {user: null, isLoggedIn: false},
  useAuth: () => ({user: null, isLoggedIn: false}),
}));
vi.mock('@common/auth/requests/use-logout', () => ({
  useLogout: () => ({mutate: vi.fn()}),
}));

import {
  completePortalLesson,
  fetchPortalCourseLearn,
  fetchPortalLesson,
} from '@app/digital-products/public/my-portal-api';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, resolve, reject};
}

const courseFixture = {
  id: 8,
  require_sequential_completion: false,
  unlocked_lesson_ids: [37, 38],
  instructor: {name: 'Nate'},
  product: {
    title: 'Advanced AI Applications',
    cover: {url: 'https://example.com/cover.jpg'},
  },
  chapters: [
    {
      id: 1,
      title: 'Chapter One',
      lessons: [
        {id: 37, title: 'First lesson', status: 'published', duration_seconds: 120},
        {id: 38, title: 'Second lesson', status: 'published', duration_seconds: null},
      ],
    },
  ],
  progress: {
    total: 2,
    completed: 0,
    percent: 0,
    completed_lesson_ids: [],
    unlocked_lesson_ids: [37, 38],
  },
};

const lesson37 = {
  id: 37,
  chapter_id: 1,
  course_id: 8,
  title: 'First lesson',
  content: null,
  summary: 'Video lesson summary.',
  video_type: null,
  video_url: null,
  video: null,
  status: 'published',
  content_type: 'video',
  resources: [],
};

const lesson38 = {
  id: 38,
  chapter_id: 1,
  course_id: 8,
  title: 'Second lesson',
  content: '<h1>Creator heading</h1><p>Reading body.</p>',
  summary: null,
  video_type: null,
  video_url: null,
  video: null,
  status: 'published',
  content_type: 'readable',
  resources: [
    {
      id: 1,
      display_name: 'Course guide',
      size: 2048,
      mime: 'application/pdf',
      created_at: '2026-01-15T10:00:00.000Z',
      file: {
        id: 9,
        name: 'guide.pdf',
        extension: 'pdf',
        file_size: 2048,
        mime: 'application/pdf',
      },
    },
  ],
};

function renderPlayer(lessonId: string) {
  return render(
    <MemoryRouter initialEntries={[`/myportal/courses/8/lessons/${lessonId}`]}>
      <Routes>
        <Route
          path="/myportal/courses/:courseId/lessons/:lessonId"
          element={<LessonPlayerPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  api.lessons = {37: lesson37, 38: lesson38};
  api.course = courseFixture;
  vi.mocked(fetchPortalLesson).mockImplementation(
    (_courseId: string, lessonId: string) =>
      Promise.resolve({
        data: {data: api.lessons[Number(lessonId)]},
      }) as any,
  );
  vi.mocked(fetchPortalCourseLearn).mockImplementation(
    () => Promise.resolve({data: {data: api.course}}) as any,
  );
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('lesson player loading gate', () => {
  test('shows a skeleton, not "This is the last lesson.", until the course lands', async () => {
    const courseCall = deferred<any>();
    vi.mocked(fetchPortalCourseLearn).mockImplementation(
      () => courseCall.promise,
    );
    const {container} = renderPlayer('37');

    await screen.findByText('No video for this lesson yet');
    expect(screen.queryByText('This is the last lesson.')).toBeNull();
    expect(
      (
        screen.getByRole('button', {name: 'Next lesson'}) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(container.querySelector('[data-slot="skeleton"]')).not.toBeNull();

    await courseCall.resolve({data: {data: courseFixture}});
    const bar = screen.getByText('Up next').closest('.rounded-card')!;
    await within(bar as HTMLElement).findByText('Second lesson');
    expect(
      (
        screen.getByRole('button', {name: 'Next lesson'}) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  test('says "This is the last lesson." only when genuinely last', async () => {
    renderPlayer('38');
    await screen.findByText('This is the last lesson.');
    expect(
      (
        screen.getByRole('button', {name: 'Next lesson'}) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  test('keeps one h1: creator h1s in lesson content become h2', async () => {
    const {container} = renderPlayer('38');
    await screen.findByText('Reading body.');
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(screen.getByRole('heading', {level: 1, name: 'Second lesson'})).toBeTruthy();
    const heading = screen.getByText('Creator heading');
    expect(heading.tagName).toBe('H2');
  });

  test('reading lessons prioritize content and put completion after reading', async () => {
    const {container} = renderPlayer('38');
    const body = await screen.findByText('Reading body.');
    expect(
      container.querySelector('.aspect-video img[src="https://example.com/cover.jpg"]'),
    ).toBeNull();
    const complete = screen.getByRole('button', {name: 'Mark complete'});
    expect(
      body.compareDocumentPosition(complete) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test('keeps the reading and completion button after a failed save', async () => {
    vi.mocked(completePortalLesson).mockRejectedValueOnce(new Error('offline'));
    renderPlayer('38');
    await screen.findByText('Reading body.');
    const complete = screen.getByRole('button', {name: 'Mark complete'});
    fireEvent.click(complete);
    await screen.findByText('Unable to update lesson progress.');
    expect(screen.getByText('Reading body.')).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Mark complete'})).toBe(complete);
    expect(complete.hasAttribute('disabled')).toBe(false);
    expect(screen.queryByText('Lesson unavailable')).toBeNull();
  });

  test('omits the overview-only tab list', async () => {
    renderPlayer('37');
    await screen.findByText('Video lesson summary.');
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(document.getElementById('lesson-overview')).not.toBeNull();
  });
});

describe('lesson player resources tab', () => {
  test('opens Resources when a video has attachments and no written summary', async () => {
    api.lessons[37] = {...lesson37, summary: '<p><br /></p>', resources: lesson38.resources};
    renderPlayer('37');

    expect(await screen.findByText('Course guide')).toBeTruthy();
    expect(screen.queryByRole('tab', {name: 'Overview'})).toBeNull();
    expect(document.getElementById('lesson-overview')).toBeNull();
  });

  test('hides the Resources tab at 0 and shows metadata at > 0', async () => {
    const {unmount} = renderPlayer('37');
    await screen.findByText('No video for this lesson yet');
    expect(
      screen.queryByRole('tab', {name: 'Resources (:count)'}),
    ).toBeNull();
    unmount();

    renderPlayer('38');
    await screen.findByText('Reading body.');
    const tab = screen.getByRole('tab', {name: 'Resources (:count)'});
    fireEvent.click(tab);
    expect(await screen.findByText('Course guide')).toBeTruthy();
    expect(screen.getByText(/PDF · 2 KB · .*2026/)).toBeTruthy();
    const download = screen.getByRole('link', {
      name: 'Download Course guide',
    });
    expect(download.className).toContain('size-11');
  });
});

describe('lesson player curriculum drawer', () => {
  test('opens the active chapter and permits expanding another chapter', async () => {
    api.course = {
      ...courseFixture,
      chapters: [
        {...courseFixture.chapters[0], lessons: [courseFixture.chapters[0].lessons[0]]},
        {id: 2, title: 'Chapter Two', lessons: [courseFixture.chapters[0].lessons[1]]},
      ],
    };
    renderPlayer('38');
    await screen.findByText('Reading body.');
    fireEvent.click(await screen.findByRole('button', {name: 'Curriculum'}));
    const dialog = await screen.findByRole('dialog');
    const first = within(dialog).getByRole('button', {name: /Chapter One/});
    const second = within(dialog).getByRole('button', {name: /Chapter Two/});
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(second.getAttribute('aria-expanded')).toBe('true');
    expect(
      within(dialog).getByRole('link', {name: /Second lesson/}).getAttribute('aria-current'),
    ).toBe('page');
    fireEvent.click(first);
    await waitFor(() => expect(first.getAttribute('aria-expanded')).toBe('true'));
    expect(await within(dialog).findByRole('link', {name: /First lesson/})).toBeTruthy();
  });

  test('has a close control and closes when a row is opened', async () => {
    renderPlayer('37');
    await screen.findByText('No video for this lesson yet');
    const trigger = await screen.findByRole('button', {name: 'Curriculum'});
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByRole('button', {name: 'Close'}),
    ).toBeTruthy();

    fireEvent.click(
      within(dialog).getByRole('link', {name: /Second lesson/}),
    );
    await screen.findByRole('heading', {name: 'Second lesson'});
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).toBeNull(),
    );
  });
});

describe('lesson player action bar on compact widths', () => {
  test('bar is static, with the footer and bottom nav below it', async () => {
    const {container} = renderPlayer('37');
    await screen.findByText('No video for this lesson yet');
    // No sticky positioning on the bar, so the portal bottom nav
    // (z-20, bottom-0) cannot cover it. jsdom has no layout, so this
    // asserts the classes that would cause the overlap, not pixels.
    expect(container.querySelector('.sticky.bottom-4')).toBeNull();
    expect(
      screen.getByRole('navigation', {name: 'Portal navigation'}),
    ).toBeTruthy();
    expect(container.querySelector('footer')).not.toBeNull();
  });
});

describe('shared curriculum states', () => {
  function renderCurriculum(
    props: Partial<React.ComponentProps<typeof CourseCurriculumList>> = {},
  ) {
    return render(
      <MemoryRouter>
        <CourseCurriculumList
          courseId={8}
          chapters={courseFixture.chapters}
          completedLessonIds={[]}
          {...props}
        />
      </MemoryRouter>,
    );
  }

  test('renders the empty state without a chapter or navigation link', () => {
    renderCurriculum({chapters: []});
    expect(screen.getByText('No lessons published yet.')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  test.each(['', 'Course curriculum', 'Advanced AI Applications'])(
    'keeps a redundant single chapter flat (%s)',
    title => {
      renderCurriculum({
        chapters: [{...courseFixture.chapters[0], title}],
        courseTitle: 'Advanced AI Applications',
      });
      expect(screen.queryByRole('button')).toBeNull();
      expect(screen.getByRole('link', {name: /First lesson/})).toBeTruthy();
      expect(screen.getByRole('link', {name: /Second lesson/})).toBeTruthy();
    },
  );

  test('shows completed lessons and duration while keeping locked and unpublished rows non-interactive', () => {
    const onLessonNavigate = vi.fn();
    renderCurriculum({
      chapters: [
        {
          id: 1,
          title: 'Chapter One',
          lessons: [
            {id: 37, title: 'Completed lesson', status: 'published', duration_seconds: 125},
            {id: 38, title: 'Locked lesson', status: 'published'},
            {id: 39, title: 'Unpublished lesson', status: 'draft'},
          ],
        },
      ],
      completedLessonIds: [37],
      unlockedLessonIds: [37, 39],
      activeLessonId: 37,
      requireSequential: true,
      onLessonNavigate,
    });
    const completed = screen.getByRole('link', {name: /Completed lesson/});
    expect(completed.getAttribute('aria-current')).toBe('page');
    // Both status labels share a single screen-reader-only span.
    expect(completed.textContent).toContain('(completed)');
    expect(completed.textContent).toContain('(current lesson)');
    expect(within(completed).getByText('2:05')).toBeTruthy();
    expect(screen.getByRole('button', {name: /Chapter One/}).textContent).toContain('1/3');
    expect(screen.queryByRole('link', {name: /Locked lesson/})).toBeNull();
    expect(screen.queryByRole('link', {name: /Unpublished lesson/})).toBeNull();
    expect(screen.getByText('Locked lesson')).toBeTruthy();
    expect(screen.getByText('Unpublished lesson')).toBeTruthy();
    expect(screen.getAllByText('(locked)')).toHaveLength(2);
    fireEvent.click(completed);
    expect(onLessonNavigate).toHaveBeenCalledTimes(1);
  });

  test('uses lesson lock flags when no explicit unlock list is provided', () => {
    renderCurriculum({
      chapters: [
        {
          id: 1,
          title: '',
          lessons: [
            {id: 37, title: 'Available lesson', status: 'published', locked: false},
            {id: 38, title: 'Flag-locked lesson', status: 'published', locked: true},
          ],
        },
        {id: 2, title: 'Next chapter', lessons: []},
      ],
      requireSequential: true,
    });
    expect(screen.getByRole('button', {name: /Chapter :number/}).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('link', {name: /Available lesson/})).toBeTruthy();
    expect(screen.queryByRole('link', {name: /Flag-locked lesson/})).toBeNull();
    expect(screen.getByText('Flag-locked lesson')).toBeTruthy();
  });
});

test('answers both quiz question types and refreshes attempt history after submission', async () => {
  const endpoint = '/api/v1/quizzes/3/attempts';
  const initialHistory = deferred<{data: {data: []}}>();
  const attempts = [
    {id: 1, score: 50, passed: false, created_at: '2026-12-07T10:00:00Z'},
    {id: 2, score: 100, passed: true, created_at: '2026-12-07T11:00:00Z'},
  ];
  const quiz = {
    id: 3,
    require_pass_to_progress: false,
    passing_score: 70,
    questions: [
      {
        id: 11,
        type: 'multiple_choice',
        question_text: 'Choose a file type',
        options: ['PDF', 'ZIP'],
      },
      {
        id: 12,
        type: 'true_false',
        question_text: 'A customer can test the download',
        options: null,
      },
    ],
  };
  let historyRequests = 0;
  vi.mocked(apiClient.get).mockImplementation(async url => {
    if (url !== endpoint) return {data: {data: quiz}};
    return historyRequests++ === 0
      ? initialHistory.promise
      : {data: {data: attempts}};
  });
  vi.mocked(apiClient.post).mockResolvedValueOnce({
    data: {
      data: {
        id: 2,
        score: 100,
        passed: true,
        correct: 2,
        total: 2,
        details: [],
      },
    },
  });

  try {
    renderPlayer('37');
    fireEvent.click(await screen.findByRole('tab', {name: /quiz/i}));
    expect(await screen.findByText('Attempt history')).toBeTruthy();
    initialHistory.resolve({data: {data: []}});
    await waitFor(() =>
      expect(screen.queryByText('Attempt history')).toBeNull(),
    );

    const file = screen.getByRole('radiogroup', {name: 'Choose a file type'});
    const delivery = screen.getByRole('radiogroup', {
      name: 'A customer can test the download',
    });
    const submit = screen.getByRole('button', {name: 'Submit quiz'});
    expect(submit).toHaveProperty('disabled', true);
    fireEvent.click(within(file).getByRole('radio', {name: 'PDF'}));
    expect(submit).toHaveProperty('disabled', true);
    fireEvent.click(within(delivery).getByRole('radio', {name: 'True'}));
    expect(submit).toHaveProperty('disabled', false);
    fireEvent.click(submit);
    expect(apiClient.post).toHaveBeenCalledWith(endpoint, {
      answers: {11: 'PDF', 12: 'true'},
    });
    expect(await screen.findByText('Attempt history')).toBeTruthy();
    expect(
      within(
        screen.getByText('Attempt history').closest('[data-slot="card"]')!,
      ).getByText('Passed'),
    ).toBeTruthy();
    expect(screen.getByText('Not passed')).toBeTruthy();
  } finally {
    vi.mocked(apiClient.get).mockImplementation(async () => ({
      data: {data: null},
    }));
  }
});
