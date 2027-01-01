/**
 * @vitest-environment jsdom
 */
import fs from 'node:fs';
import path from 'node:path';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {act, fireEvent, render, screen} from '@testing-library/react';
import {AxiosError} from 'axios';
import userEvent from '@testing-library/user-event';
import {createMemoryRouter, RouterProvider} from 'react-router';
import {beforeAll, beforeEach, describe, expect, test, vi} from 'vitest';
import {Component} from './create-course-page';
import {CourseSettingsCoverField} from './course-settings-fields';

const source = fs.readFileSync(
  path.resolve('resources/client/dashboard/courses/create-course-page.tsx'),
  'utf8',
);

describe('responsive course creation header', () => {
  test('keeps a labeled Preview and the primary action in one mobile row', () => {
    expect(source).toContain('max-sm:h-14 max-sm:flex-nowrap max-sm:py-0');
    expect(source).toContain('<Breadcrumb.Root className="me-auto w-auto min-w-0">');
    expect(source).toContain('<h1 className="sr-only">');
    expect(source).toContain('max-sm:min-h-11 max-sm:min-w-11');
    expect(source).toContain('aria-label={trans({message: \'Preview\'})}');
    expect(source).toContain('<Trans message="Create course" />');
    expect(source).toContain('<Trans message="Creating..." />');
  });
});

describe('course creation page', () => {
  test('reads billing and price through the shared prefill parser', () => {
    expect(source).toContain('parseWizardPrefill');
    expect(source).not.toContain("searchParams.get('price_cents')");
  });

  test('renders All products › Create course and shared form primitives', () => {
    expect(source).toContain('<Breadcrumb.Root');
    expect(source).toContain('<Breadcrumb.Link to="/dashboard/items">');
    expect(source).toContain(
      '<Breadcrumb.Page className="font-semibold max-sm:block max-sm:min-w-0 max-sm:truncate">',
    );
    expect(source).not.toContain('ArrowLeftIcon');
    expect(source).toContain('<ProductFormField');
    expect(source).toContain('aria-invalid');
  });

  test('only shows a price field for paid billing', () => {
    expect(source).toContain("const isFree = billingMode === 'free'");
    expect(source).toContain("{billingMode === 'paid' && (");
    expect(source).toContain('label="Price (ETB)"');
  });

  test('keeps spinner submit state and uncertain-creation recovery', () => {
    expect(source).toContain('<Spinner');
    expect(source).toContain('creationUncertain');
    expect(source).toContain('Check My Items');
  });

  test('labels static copy through Trans', () => {
    expect(source).toContain('<Trans message="Create course" />');
    expect(source).toContain('label="Course title"');
    expect(source).toContain('label="Price (ETB)"');
    expect(source).not.toContain("setError('Add a course title");
  });
});

describe('wizard handoff continuity', () => {
  const source = fs.readFileSync(
    path.resolve('resources/client/dashboard/courses/create-course-page.tsx'),
    'utf8',
  );

  test('prefills silently like the digital form — no "previous step" seam copy', () => {
    expect(source).toContain('parseWizardPrefill');
    expect(source).not.toContain('From previous step');
  });

  test('desktop uses two always-open form columns without customer preview', () => {
    expect(source).toContain('max-w-6xl');
    expect(source).toContain('lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,1fr)]');
    expect(source).not.toContain('ProductFormProgress');
    expect(source).not.toContain('Accordion.Root');
    expect(source).not.toContain('ProductFormSection');
    expect(source).not.toContain('xl:sticky');
  });

  test('customer preview opens through the shared read-only dialog', () => {
    expect(source).toContain('StorefrontProductPreview');
    expect(source).not.toContain('<Card.Root>');
    expect(source).toContain('<ProductPreviewDialog');
    expect(source).toContain('<Trans message="Preview" />');
    expect(source).not.toContain('<aside className="min-w-0 lg:sticky lg:top-6">');
  });

  test('panel headers share the product editor section primitive', () => {
    expect(source).toContain('title="About Course"');
    expect(source).toContain('title="Course details"');
    expect(source).not.toContain('BuilderSectionHeader');
    expect(source).not.toMatch(/settings.*TagIcon|icon: TagIcon/);
  });
});
describe('uncertain creation recovery', () => {
  const source = fs.readFileSync(
    path.resolve('resources/client/dashboard/courses/create-course-page.tsx'),
    'utf8',
  );

  test('blocks duplicate POST while creating or after an uncertain response', () => {
    expect(source).toContain('disabled={creating || creationUncertain}');
    expect(source).toContain('createInFlight.current || uncertainRequest.current || creationUncertain');
    expect(source).toContain('createInFlight.current = true');
    expect(source).toContain('createInFlight.current = false');
  });

  test('keeps the items escape hatch', () => {
    expect(source).toContain('creationUncertain');
    expect(source).toContain('Check My Items');
  });
});

/* ── Task B — inline course settings in the two-step create flow ──
 *
 * About Course + Course details are always-open panels: shared settings
 * fields (same module as the builder dialog) and create submit follows
 * POST /items with a best-effort PUT /courses/{id} for the settings
 * subset. A rejected PUT must never re-create the course.
 */

// jsdom has no layout: ProseMirror queries Range rects while the settings
// description editor mounts (same stub as the other TipTap-owning suites),
// and its mousedown handler calls document.elementFromPoint (jsdom omits it).
beforeAll(() => {
  const emptyRect: DOMRect = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  };
  Range.prototype.getBoundingClientRect = () => emptyRect;
  Range.prototype.getClientRects = () =>
    ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: function* () {},
    }) as unknown as DOMRectList;
  document.elementFromPoint = () => document.body;
});

const mockPost = vi.hoisted(() => vi.fn());
const mockPut = vi.hoisted(() => vi.fn());

vi.mock('@common/http/query-client', async () => {
  const {QueryClient} = await import('@tanstack/react-query');
  return {
    queryClient: new QueryClient({defaultOptions: {queries: {retry: false}}}),
    apiClient: {
      get: () => Promise.resolve({data: {data: []}}),
      post: mockPost,
      put: mockPut,
      delete: () => Promise.resolve({data: {data: []}}),
      request: () => Promise.resolve({data: {data: []}}),
    },
  };
});

// CroppedCover runs a crop + XHR-upload pipeline jsdom cannot drive (object
// URLs, an upload strategy, a crop dialog). The branch the cover test guards
// is the page wiring of the field's onChange(url, entry) contract — which
// CourseSettingsCoverField maps to onChange(url, entry?.id ?? null) — so the
// stub calls that same contract with a fake entry instead of uploading.
vi.mock('@common/uploads/components/cropped-image-selector', () => ({
  CroppedCover: ({
    onChange,
  }: {
    value: string;
    onChange: (url: string, entry?: {id: number}) => void;
  }) => (
    <>
      <button
        type="button"
        onClick={() => onChange('https://cdn.test/cover.png', {id: 456})}
      >
        Set cover
      </button>
      <button type="button" onClick={() => onChange('')}>
        Clear cover
      </button>
    </>
  ),
}));

test.each([true, false])('course cover field forwards upload and removal (compact=%s)', async compact => {
  const onChange = vi.fn();
  render(<CourseSettingsCoverField value="" compact={compact} onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', {name: 'Set cover'}));
  expect(onChange).toHaveBeenLastCalledWith('https://cdn.test/cover.png', 456);
  await userEvent.click(screen.getByRole('button', {name: 'Clear cover'}));
  expect(onChange).toHaveBeenLastCalledWith('', null);
});

function mount(url = '/dashboard/items/new/course?billing=free') {
  const router = createMemoryRouter(
    [
      {path: '/dashboard/items/new/course', element: <Component />},
      {
        path: '/dashboard/items/:productId/course',
        element: <p>course builder</p>,
      },
      {path: '*', element: <p>not found</p>},
    ],
    {initialEntries: [url]},
  );
  render(
    <QueryClientProvider
      client={new QueryClient({defaultOptions: {queries: {retry: false}}})}
    >
      <DashboardLayoutContextProvider name="test">
        {() => <RouterProvider router={router} />}
      </DashboardLayoutContextProvider>
    </QueryClientProvider>,
  );
  return router;
}

function submitForm() {
  const form = document.getElementById('course-create-form');
  expect(form).not.toBeNull();
  fireEvent.submit(form as HTMLFormElement);
}

// Plain controlled inputs take one change event — per-keystroke user-event
// typing is the expensive path under jsdom and buys nothing here (only the
// TipTap editor needs real key events, see typeDescription below).
function typeTitle(title = 'Cafe') {
  fireEvent.change(screen.getByRole('textbox', {name: /course title/i}), {
    target: {value: title},
  });
}

async function openSettingsSection(
  _user?: ReturnType<typeof userEvent.setup>,
) {
  void _user;
  // Settings are always visible (no accordion) — wait for the shared fields.
  await screen.findByText('Description');
}

function addOutcome(text: string) {
  fireEvent.change(screen.getByRole('textbox', {name: "What you'll learn"}), {
    target: {value: text},
  });
  fireEvent.click(screen.getByRole('button', {name: 'Add'}));
}

/**
 * One real keystroke into the shared TipTap description editor (the section
 * must be open). ProseMirror only accepts DOM-driven key events, and every
 * keystroke costs a full editor transaction — callers pass a single
 * character, enough to give the editor non-empty content.
 */
async function typeDescription(
  user: ReturnType<typeof userEvent.setup>,
  text: string,
) {
  const editor = await vi.waitFor(() => {
    const el = document.querySelector('.ProseMirror');
    expect(el).toBeTruthy();
    return el as HTMLElement;
  });
  await user.click(editor);
  await user.keyboard(text);
}

beforeEach(() => {
  mockPost.mockReset();
  mockPost.mockResolvedValue({data: {data: {id: 900}}});
  mockPut.mockReset();
});

describe('Course creation uncertainty and duplicate prevention', () => {
  test('an unacknowledged POST blocks further creates and keeps Check My Items accessible', async () => {
    mockPost.mockRejectedValueOnce(new AxiosError('Network error', 'ERR_NETWORK'));
    mount();
    typeTitle('Synthetic course');

    submitForm();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('We could not confirm whether the course was created.');
    await vi.waitFor(() => {
      expect((screen.getByRole('button', {name: 'Create course'}) as HTMLButtonElement).disabled).toBe(true);
    });
    expect(screen.getByRole('link', {name: 'Check My Items'})).toBeTruthy();

    submitForm(); // Even a programmatic submit must not issue another POST.
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPut).not.toHaveBeenCalled();
  });

  test('a definite HTTP rejection permits a deliberate user retry', async () => {
    mockPost.mockRejectedValueOnce(new AxiosError(
      'Unprocessable',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 422,
        data: {message: 'Course cannot be created yet.'},
        statusText: 'Unprocessable Content',
        headers: {},
        config: {} as never,
      },
    ));
    mount();
    typeTitle('Synthetic course');

    submitForm();
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Course cannot be created yet.');
    await vi.waitFor(() => {
      expect((screen.getByRole('button', {name: 'Create course'}) as HTMLButtonElement).disabled).toBe(false);
    });
    submitForm();
    expect(await screen.findByText('course builder')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledTimes(2);
  });

  test('a 503 response stays uncertain and does not invite duplicate creation', async () => {
    mockPost.mockRejectedValueOnce(new AxiosError(
      'Service unavailable',
      'ERR_BAD_RESPONSE',
      undefined,
      undefined,
      {
        status: 503,
        data: {message: 'Temporary server error'},
        statusText: 'Service Unavailable',
        headers: {},
        config: {} as never,
      },
    ));
    mount();
    typeTitle('Synthetic course');
    submitForm();
    expect((await screen.findByRole('alert')).textContent).toContain('We could not confirm whether the course was created.');
    await vi.waitFor(() => {
      expect((screen.getByRole('button', {name: 'Create course'}) as HTMLButtonElement).disabled).toBe(true);
    });
    submitForm();
    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  test('malformed success payload cannot cause a second create POST', async () => {
    mockPost.mockResolvedValueOnce({data: {data: {}}});
    mount();
    typeTitle('Synthetic course');
    submitForm();
    expect((await screen.findByRole('alert')).textContent).toContain('We could not confirm whether the course was created.');
    await vi.waitFor(() => {
      expect((screen.getByRole('button', {name: 'Create course'}) as HTMLButtonElement).disabled).toBe(true);
    });
    submitForm();
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPut).not.toHaveBeenCalled();
  });

  test('synchronous repeated submissions share one in-flight POST', async () => {
    let resolvePost: ((payload: unknown) => void) | undefined;
    mockPost.mockImplementationOnce(() => new Promise(resolve => { resolvePost = resolve; }));
    mount();
    typeTitle('Synthetic course');
    submitForm();
    submitForm();
    expect(mockPost).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolvePost!({data: {data: {id: 900, course: {id: 77}}}});
    });
    expect(await screen.findByText('course builder')).toBeTruthy();
  });
});

describe('inline course settings', () => {
  test('renders all shared fields with an accessible description editor', async () => {
    mount();
    await openSettingsSection();

    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText('Course details')).toBeTruthy();
    expect(screen.getByText('About Course')).toBeTruthy();
    expect(screen.queryByText('Course settings')).toBeNull();
    expect(screen.getByText('Cover image')).toBeTruthy();
    expect(await screen.findByText('Description')).toBeTruthy();
    expect(await screen.findByRole('textbox', {name: 'Description'})).toBeTruthy();
    expect(screen.getByRole('textbox', {name: "What you'll learn"})).toBeTruthy();
    await vi.waitFor(() => {
      expect(document.querySelector('.ProseMirror')).toBeTruthy();
    });
  });

  test('settings description editor accepts typed content', async () => {
    const user = userEvent.setup();
    mount();
    await openSettingsSection(user);
    await typeDescription(user, 'Cafe basics');
    const matches = await screen.findAllByText('Cafe basics');
    expect(matches.some(el => el.closest('.ProseMirror'))).toBe(true);
  }, 10_000);

  test('submitting with untouched optional settings sends valid empty shapes once', async () => {
    mount();
    typeTitle();
    submitForm();

    expect(await screen.findByText('course builder')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledWith('/api/v1/items', {
      title: 'Cafe',
      description: null,
      learning_outcomes: [],
      cover_file_entry_id: null,
      price_cents: 0,
      currency: 'etb',
      type: 'course',
    });
    expect(mockPut).not.toHaveBeenCalled();
  });

  test('Enter adds a learning outcome without submitting the course', async () => {
    const user = userEvent.setup();
    mount();
    typeTitle();
    await openSettingsSection(user);
    const outcome = screen.getByRole('textbox', {name: "What you'll learn"});
    await user.type(outcome, 'Learn a new skill{Enter}');
    expect(screen.getByText('Learn a new skill')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });

  test('submits description, outcomes, and cover together in the create request', async () => {
    const user = userEvent.setup();
    mount();
    typeTitle();
    await openSettingsSection(user);
    await typeDescription(user, 'X');
    addOutcome('Ship a working course');
    await user.click(screen.getByRole('button', {name: 'Set cover'}));

    submitForm();

    expect(await screen.findByText('course builder')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledWith('/api/v1/items', {
      title: 'Cafe',
      description: '<p>X</p>',
      learning_outcomes: ['Ship a working course'],
      cover_file_entry_id: 456,
      price_cents: 0,
      currency: 'etb',
      type: 'course',
    });
    expect(mockPut).not.toHaveBeenCalled();
  }, 10_000);

  test('creation does not depend on a nested course id in the response', async () => {
    mockPost.mockResolvedValueOnce({data: {data: {id: 900}}});
    const user = userEvent.setup();
    mount();
    typeTitle();
    await openSettingsSection(user);
    addOutcome('Ship a working course');

    submitForm();

    expect(await screen.findByText('course builder')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPut).not.toHaveBeenCalled();
  });

  test('an emptied description sends null alongside other settings', async () => {
    const user = userEvent.setup();
    mount();
    typeTitle();
    await openSettingsSection(user);
    await typeDescription(user, 'X');
    await user.keyboard('{Control>}a{/Control}');
    await user.keyboard('{Backspace}');
    addOutcome('Ship a working course');

    submitForm();

    expect(await screen.findByText('course builder')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledWith('/api/v1/items', {
      title: 'Cafe',
      description: null,
      learning_outcomes: ['Ship a working course'],
      cover_file_entry_id: null,
      price_cents: 0,
      currency: 'etb',
      type: 'course',
    });
    expect(mockPut).not.toHaveBeenCalled();
  }, 10_000);

  test('a whitespace-only description is sent as null', async () => {
    const user = userEvent.setup();
    mount();
    typeTitle();
    await openSettingsSection(user);
    await typeDescription(user, ' ');

    submitForm();

    expect(await screen.findByText('course builder')).toBeTruthy();
    expect(mockPost).toHaveBeenCalledWith('/api/v1/items', {
      title: 'Cafe',
      description: null,
      learning_outcomes: [],
      cover_file_entry_id: null,
      price_cents: 0,
      currency: 'etb',
      type: 'course',
    });
    expect(mockPut).not.toHaveBeenCalled();
  }, 10_000);

  test('marks About Course as optional without showing a setup meter', () => {
    mount();
    const section = screen.getByRole('heading', {name: 'About Course'}).closest('section');

    expect(section?.textContent).toContain('Optional');
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});

describe('core UI consistency with product editors', () => {
  const courseFields = fs.readFileSync(
    path.resolve('resources/client/dashboard/courses/course-settings-fields.tsx'),
    'utf8',
  );

  test('uses shared product section chrome and bordered description input without dark overrides', () => {
    expect(source).toContain('<ProductEditorSection');
    expect(source).not.toContain('border-b border-border pb-3');
    expect(courseFields).toContain('rounded-input border border-input bg-background');
    expect(courseFields).not.toContain('dark:prose-invert');
  });
});
