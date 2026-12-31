/**
 * @vitest-environment jsdom
 *
 * The service form is one page serving two routes — `/dashboard/services/new`
 * and `/dashboard/services/:serviceId/edit` — so the create/edit split lives in
 * `useParams`, not in the component tree. These tests mount the real route
 * paths through a memory router and drive the page the way a creator does:
 * read the shell (breadcrumb, segmented four-stage navigation and on-demand preview),
 * type a title, and save with the keyboard shortcut.
 *
 * Everything the page fetches goes through the mocked `apiClient`, so the tests
 * assert real wiring: which URL the save hits (PUT vs POST) and that the
 * preview tracks the same state the form writes.
 */
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {act, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {AxiosError} from 'axios';
import {createMemoryRouter, RouterProvider} from 'react-router';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {Component} from './service-form-page';
import type {CreatorServiceResource} from './service-form-state';

// jsdom has no layout: the TipTap description editor in the Basics section
// queries Range rects while its view mounts (same stub as
// digital-product-form-page.hydrate.dom.test.tsx).
beforeAll(() => {
  if (typeof Element.prototype.getAnimations !== 'function') {
    Object.defineProperty(Element.prototype, 'getAnimations', {value: () => [], configurable: true});
  }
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
});

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('@common/http/query-client', () => ({
  apiClient: {
    get: api.get,
    post: api.post,
    put: api.put,
    delete: api.remove,
  },
}));

const stores = [{id: 7, name: 'My Store'}];

const serverService: CreatorServiceResource = {
  id: 3,
  title: 'Brand identity sprint',
  slug: 'brand-identity-sprint',
  status: 'draft',
  category: 'Design',
  skills: ['Branding', 'Illustration'],
  short_description: 'A custom logo and identity built for your brand.',
  description: '<p>The full story of the service.</p>',
  video_url: null,
  live_demo_url: null,
  contact_channels: [
    {type: 'whatsapp', label: 'Chat on WhatsApp', value: '+251911234567'},
  ],
  cover: null,
  gallery: [],
  packages: [
    {
      id: 11,
      name: 'Starter',
      description: '',
      price_cents: 150000,
      currency: 'ETB',
      delivery_days: 7,
      revisions: 2,
      features: [],
      position: 1,
    },
  ],
  faqs: [],
  store: {id: 7, name: 'My Store', short_url: 'mystore'},
  public_url: 'https://linket.test/mystore/services/brand-identity-sprint',
};

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  api.put.mockReset();
  api.remove.mockReset();

  api.get.mockImplementation((url: string) => {
    if (url.startsWith('/api/v1/services/')) {
      return Promise.resolve({data: {data: serverService}});
    }
    return Promise.resolve({data: {data: url.includes('service-categories') ? [] : stores}});
  });
  api.post.mockResolvedValue({data: {data: serverService}});
  api.put.mockResolvedValue({data: {data: serverService}});
  api.remove.mockResolvedValue({data: {data: {}}});
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Mounts the real route shape so `useParams` supplies (or omits) serviceId. */
function mountPage(path: '/dashboard/services/new' | '/dashboard/services/3/edit') {
  const router = createMemoryRouter(
    [
      {path: '/dashboard/services/new', element: <Component />},
      {
        path: '/dashboard/services/:serviceId/edit',
        element: <Component />,
      },
      {path: '/dashboard/services', element: <div>Services index</div>},
      {path: '*', element: <div>Not found</div>},
    ],
    {initialEntries: [path]},
  );
  const queryClient = new QueryClient({
    defaultOptions: {queries: {retry: false}},
  });

  render(
    <QueryClientProvider client={queryClient}>
      <DashboardLayoutContextProvider name="test">
        {() => <RouterProvider router={router} />}
      </DashboardLayoutContextProvider>
    </QueryClientProvider>,
  );
  return router;
}

/** Wait for the authorized store selection, not merely a visible editor. */
async function waitForForm() {
  await screen.findByRole('tab', {name: 'Details & media'});
  await waitFor(() => expect(screen.getByRole('button', {name: 'Preview'}).hasAttribute('disabled')).toBe(false));
  return screen.findByRole('tab', {name: 'Packages & settings'});
}

function titleInput(): HTMLInputElement {
  return screen.getByRole('textbox', {name: 'Title'}) as HTMLInputElement;
}

/** Cmd+S anywhere on the page saves the draft, exactly like the product editor. */
async function pressSaveShortcut() {
  await act(async () => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 's',
        metaKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
}

describe('the service form shell', () => {
  test('create mode offers the whole form under the "New service" heading', async () => {
    mountPage('/dashboard/services/new');
    await waitForForm();

    expect(document.querySelector('[data-slot="breadcrumb"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="breadcrumb-page"]')?.textContent).toBe('Create a service');
    expect(screen.queryByRole('button', {name: 'Back to services'})).toBeNull();
    expect(
      screen.getByRole('heading', {level: 1, name: /Create a service/}),
    ).toBeTruthy();
    expect(screen.getByRole('tab', {name: 'Details & media'}).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', {name: 'Packages & settings'}).getAttribute('aria-selected')).toBe('false');
    expect(screen.getByRole('button', {name: 'Preview'})).toBeTruthy();
    expect(screen.queryByRole('complementary', {name: 'Service preview'})).toBeNull();
    expect(screen.queryByRole('dialog', {name: 'Customer preview'})).toBeNull();
    expect(screen.queryByRole('navigation', {name: 'Service creation steps'})).toBeNull();
    expect(screen.getByRole('heading', {name: 'Basics'})).toBeTruthy();
    expect(screen.getByRole('heading', {name: 'Media and links'})).toBeTruthy();
    const basicsCard = screen.getByRole('heading', {name: 'Basics'}).closest('[data-slot="card"]');
    expect(basicsCard?.className).toContain('rounded-card');
    expect(basicsCard?.className).toContain('ring-1 ring-foreground/10');
    expect(screen.queryByText('Name the offer and describe it in one clear line.')).toBeNull();
    expect(screen.getByRole('button', {name: 'About Basics'})).toBeTruthy();
    const titleField = titleInput().closest('[data-slot="field"]');
    expect(titleField?.className).toContain('focus-visible:not([aria-invalid=true])');
    expect(titleField?.className).toContain('outline-primary');
    expect(titleField?.className).toContain('gap-2');
    expect(screen.queryByText('A clear name, for example Logo design.')).toBeNull();
    // The editor has its own transient loading status. Once it is ready,
    // the original form status remains the only live status.
    await screen.findByRole('textbox', {name: 'Description', exact: true});
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  test('section help reveals the same guidance without persistent header clutter', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();

    await user.click(screen.getByRole('button', {name: 'About Basics'}));
    expect(await screen.findByText('Name the offer and describe it in one clear line.')).toBeTruthy();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));
    expect(screen.queryByText('Offer clear packages, or let customers request a quote.')).toBeNull();
    await user.click(screen.getByRole('button', {name: 'About Packages'}));
    expect(await screen.findByText('Offer clear packages, or let customers request a quote.')).toBeTruthy();
  });

  test('loading uses an accessible editor-shaped skeleton instead of giant blocks', () => {
    api.get.mockImplementation(() => new Promise(() => {}));
    mountPage('/dashboard/services/3/edit');
    const loading = screen.getByText('Loading service editor').closest('[role="status"]');
    expect(loading?.getAttribute('aria-busy')).toBe('true');
    expect(loading?.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(6);
    expect(loading?.querySelectorAll('.h-72, .h-48')).toHaveLength(0);
    expect(loading?.querySelector('div[aria-hidden="true"]')?.className)
      .toContain('lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,1fr)]');
  });

  test('package, FAQ and contact length guidance matches the Laravel contract', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();

    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));
    await user.click(screen.getByRole('switch', {name: 'Enable Basic package'}));
    await user.click(screen.getByRole('button', {name: 'Add package description'}));
    expect(screen.getByRole('textbox', {name: 'Package description'}).getAttribute('maxlength')).toBe('3000');
    expect(screen.getByText('0/3000')).toBeTruthy();

    await user.click(screen.getByRole('button', {name: 'FAQ'}));
    await user.click(screen.getByRole('button', {name: 'Add FAQ'}));
    expect(screen.getByRole('textbox', {name: 'Answer'}).getAttribute('maxlength')).toBe('3000');

    await user.click(screen.getByRole('button', {name: 'Contact buttons'}));
    await user.click(screen.getByRole('button', {name: 'Add contact button'}));
    expect(screen.getByRole('textbox', {name: 'WhatsApp number'}).getAttribute('maxlength')).toBe('300');
  });

  test('contact channels guide input and restore focus after removing a row', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();
    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));
    await user.click(screen.getByRole('button', {name: 'Contact buttons'}));
    const add = screen.getByRole('button', {name: 'Add contact button'});
    await user.click(add);
    const first = screen.getByRole('group', {name: 'Contact button 1'});
    const channel = within(first).getByRole('combobox', {name: 'Type'});
    expect(document.activeElement).toBe(channel);
    const phone = within(first).getByRole('textbox', {name: 'WhatsApp number'});
    expect(phone).toHaveProperty('inputMode', 'tel');
    await user.type(phone, '123');
    expect(phone.getAttribute('aria-invalid')).toBe('true');
    expect(within(first).getByText('This value will not produce a valid link yet.')).toBeTruthy();
    await user.clear(phone);
    await user.type(phone, '+251911234567');
    expect(phone.getAttribute('aria-invalid')).not.toBe('true');

    await user.click(channel);
    const email = await screen.findByRole('option', {name: 'Email'});
    expect(email.querySelector('svg')).toBeTruthy();
    await user.click(email);
    const address = within(first).getByRole('textbox', {name: 'Email address'});
    expect(address).toHaveProperty('inputMode', 'email');
    expect(address).toHaveProperty('value', '+251911234567');
    await user.clear(address);
    await user.type(address, 'hello@example.test');
    await user.type(within(first).getByRole('textbox', {name: 'Button label'}), 'Email us');
    expect(within(first).getByText('Email us')).toBeTruthy();

    await user.click(within(first).getByRole('button', {name: 'Remove contact button 1'}));
    expect(screen.queryByRole('group', {name: 'Contact button 1'})).toBeNull();
    expect(document.activeElement).toBe(add);
    expect(api.post).not.toHaveBeenCalled();
  }, 20_000);

  test('optional settings stay compact until requested', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();

    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));
    const faq = screen.getByRole('button', {name: 'FAQ'});
    const buyerQuestions = screen.getByRole('button', {name: 'Questions for buyers'});
    const contacts = screen.getByRole('button', {name: 'Contact buttons'});
    expect(faq.getAttribute('aria-expanded')).toBe('false');
    expect(buyerQuestions.getAttribute('aria-expanded')).toBe('false');
    expect(contacts.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', {name: 'Add FAQ'})).toBeNull();
    await user.click(faq);
    expect(faq.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', {name: 'Add FAQ'})).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'Add question'})).toBeNull();
    await user.click(buyerQuestions);
    expect(screen.getByRole('button', {name: 'Add question'})).toBeTruthy();
  });

  test('creator edits up to three optional buyer questions without writes', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();

    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));
    await user.click(screen.getByRole('button', {name: 'Questions for buyers'}));
    const add = screen.getByRole('button', {name: 'Add question'});
    for (let index = 0; index < 3; index += 1) {
      await user.click(add);
    }
    expect(add).toHaveProperty('disabled', true);
    expect(screen.getByText('Maximum 3 buyer questions reached.')).toBeTruthy();
    const first = screen.getByRole('textbox', {name: 'Question 1'});
    expect(first.getAttribute('maxlength')).toBe('160');
    await user.type(first, 'What is your deadline?');

    await user.click(screen.getByRole('tab', {name: 'Details & media'}));
    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));
    expect(screen.getByRole('textbox', {name: 'Question 1'})).toHaveProperty(
      'value', 'What is your deadline?',
    );
    expect(api.post).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', {name: 'Remove question 2'}));
    expect(screen.getAllByRole('textbox', {name: /^Question [12]$/})).toHaveLength(2);
  });

  test('FAQ and contact repeaters stop at the API maximums', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();
    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));

    await user.click(screen.getByRole('button', {name: 'FAQ'}));
    const addFaq = screen.getByRole('button', {name: 'Add FAQ'});
    for (let index = 0; index < 20; index += 1) {
      await user.click(addFaq);
    }
    expect(addFaq).toHaveProperty('disabled', true);
    expect(screen.getByText('Maximum 20 FAQs reached.')).toBeTruthy();

    await user.click(screen.getByRole('button', {name: 'Contact buttons'}));
    const addContact = screen.getByRole('button', {name: 'Add contact button'});
    for (let index = 0; index < 6; index += 1) {
      await user.click(addContact);
    }
    expect(addContact).toHaveProperty('disabled', true);
    expect(screen.getByText('Maximum 6 contact buttons reached.')).toBeTruthy();
  }, 15_000);

  test('both service tabs are accessible, navigable and retain unsaved fields', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();

    expect(screen.getByRole('tab', {name: 'Details & media'}).getAttribute('aria-selected')).toBe('true');
    await user.type(titleInput(), 'Custom brand consulting');
    const descriptionEditor = await screen.findByRole('textbox', {name: 'Description'});
    expect(descriptionEditor).not.toBeNull();
    expect(screen.getByRole('heading', {name: 'Media and links'})).toBeTruthy();

    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));
    expect(screen.getByRole('tab', {name: 'Packages & settings'}).getAttribute('aria-selected')).toBe('true');
    expect(document.getElementById('description')).toBe(descriptionEditor);
    expect(screen.getByRole('heading', {name: 'Packages'})).toBeTruthy();
    expect(screen.getByRole('heading', {name: 'FAQ'})).toBeTruthy();
    expect(screen.getByRole('heading', {name: 'Contact buttons'})).toBeTruthy();

    await user.click(screen.getByRole('tab', {name: 'Details & media'}));
    expect(titleInput().value).toBe('Custom brand consulting');
    expect(api.post).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();
  });

  test('edit preview does not emit duplicate React key warnings', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mountPage('/dashboard/services/3/edit');
    await waitForForm();
    await waitFor(() => expect(titleInput().value).toBe('Brand identity sprint'));

    const messages = errorSpy.mock.calls.flat().map(String);
    expect(messages.some(message => message.includes('same key'))).toBe(false);
  });

  test('edit mode loads the service and hydrates the form from it', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/3/edit');
    await waitForForm();

    expect(api.get).toHaveBeenCalledWith('/api/v1/services/3', expect.objectContaining({signal: expect.any(AbortSignal)}));
    expect(api.get).toHaveBeenCalledWith('/api/v1/stores?per_page=100&fields_preset=editor-picker', expect.objectContaining({signal: expect.any(AbortSignal)}));
    expect(
      screen.getByRole('heading', {level: 1, name: /Edit service/}),
    ).toBeTruthy();
    await waitFor(() =>
      expect(titleInput().value).toBe('Brand identity sprint'),
    );
    // The on-demand dialog uses the same hydrated form state.
    await user.click(screen.getByRole('button', {name: 'Preview'}));
    const dialog = screen.getByRole('dialog', {name: 'Customer preview'});
    expect(await within(dialog).findByRole('heading', {name: 'Brand identity sprint'}, {timeout: 10000})).toBeTruthy();
    expect(within(dialog).getByRole('heading', {name: 'Starter'})).toBeTruthy();
  });

  test('the header carries both save actions, named for screen readers too', async () => {
    mountPage('/dashboard/services/new');
    await waitForForm();

    const saveDraft = screen.getByRole('button', {name: 'Save draft'});
    expect(saveDraft.getAttribute('aria-label')).toBe('Save draft');

    const publish = screen.getByRole('button', {name: 'Publish service'});
    expect(publish.getAttribute('aria-label')).toBe('Publish service');
  });

  test('published service action is named Save changes, matching its visible label', async () => {
    api.get.mockImplementation((url: string) => Promise.resolve({data: {data: url.startsWith('/api/v1/services/') ? {...serverService, status: 'published'} : stores}}));
    mountPage('/dashboard/services/3/edit');
    await waitForForm();
    expect(screen.getByRole('button', {name: 'Save changes'})).toBeTruthy();
    expect(screen.queryByRole('button', {name: 'Publish service'})).toBeNull();
  });

  test('delete is offered in edit mode, and never in create mode', async () => {
    mountPage('/dashboard/services/new');
    await waitForForm();
    // A service that does not exist yet has nothing to delete.
    expect(screen.queryByRole('button', {name: 'Delete'})).toBeNull();
  });

  test('edit mode offers delete alongside the two save actions', async () => {
    mountPage('/dashboard/services/3/edit');
    await waitForForm();

    const remove = screen.getByRole('button', {name: 'Delete'});
    expect(remove.getAttribute('aria-label')).toBe('Delete');
    expect(screen.getByRole('button', {name: 'Save draft'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Publish service'})).toBeTruthy();
  });
});

describe('the preview is on-demand and live', () => {
  test('typing updates the preview when opened, without saving or publishing', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();

    expect(screen.queryByRole('dialog', {name: 'Customer preview'})).toBeNull();
    await user.click(screen.getByRole('button', {name: 'Preview'}));
    const dialog = screen.getByRole('dialog', {name: 'Customer preview'});
    expect(await within(dialog).findByRole('heading', {name: 'Untitled service'}, {timeout: 10000})).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', {name: 'Close'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.type(titleInput(), 'Logo design');
    // Reopening the single preview reflects edits made after closing it.
    expect(screen.queryByRole('complementary', {name: 'Service preview'})).toBeNull();
    await user.click(screen.getByRole('button', {name: 'Preview'}));

    expect(await within(screen.getByRole('dialog', {name: 'Customer preview'})).findByRole('heading', {name: 'Logo design'}, {timeout: 10000})).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();
  });
});

describe('load failure recovery', () => {
  test('a network failure shows retry rather than incorrectly demanding a new storefront', async () => {
    const user = userEvent.setup();
    api.get.mockRejectedValueOnce(new Error('Network unavailable'));
    mountPage('/dashboard/services/new');

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Unable to load service')).toBeTruthy();
    expect(screen.getByText('Network unavailable')).toBeTruthy();
    expect(screen.queryByText('Create a storefront first')).toBeNull();
    expect(screen.getByRole('button', {name: 'Publish service'}).hasAttribute('disabled')).toBe(true);

    await user.click(screen.getByRole('button', {name: 'Try again'}));
    await waitForForm();
    expect(screen.getByRole('button', {name: 'Preview'})).toBeTruthy();
  });
});

describe('isolated service editor resilience', () => {
  test('new draft accepts typing before the store request settles without permitting writes', async () => {
    const user = userEvent.setup();
    let rejectFirst!: (reason: unknown) => void;
    let resolveRetry!: (value: unknown) => void;
    let storeCalls = 0;
    api.get.mockImplementation((url: string) => {
      if (url.includes('service-categories')) return Promise.resolve({data: {data: []}});
      return ++storeCalls === 1
        ? new Promise((_, reject) => { rejectFirst = reject; })
        : new Promise(resolve => { resolveRetry = resolve; });
    });
    mountPage('/dashboard/services/new');
    await user.type(titleInput(), 'Preserve fast typing');
    const draft = screen.getByRole('button', {name: 'Save draft'});
    const publish = screen.getByRole('button', {name: 'Publish service'});
    expect(draft.hasAttribute('disabled')).toBe(true);
    expect(publish.hasAttribute('disabled')).toBe(true);
    expect(document.getElementById('store_id')?.hasAttribute('disabled')).toBe(true);
    expect(document.querySelector('#service-step-media [inert]')).not.toBeNull();
    await pressSaveShortcut();
    expect(api.post).not.toHaveBeenCalled();

    await act(async () => rejectFirst(new Error('Synthetic store outage')));
    expect(await screen.findByText('Unable to load service')).toBeTruthy();
    expect(titleInput().value).toBe('Preserve fast typing');
    expect(publish.hasAttribute('disabled')).toBe(true);
    await user.click(screen.getByRole('button', {name: 'Try again'}));
    await act(async () => resolveRetry({data: {data: stores}}));
    await waitForForm();
    expect(storeCalls).toBe(2);
    expect(titleInput().value).toBe('Preserve fast typing');
    expect(publish.hasAttribute('disabled')).toBe(false);
    expect(document.getElementById('store_id')?.textContent).toContain('My Store');
    expect(document.querySelector('#service-step-media [inert]')).toBeNull();
    expect(api.post).not.toHaveBeenCalled();
  });

  test('confirmed empty account disables writes without erasing the draft entered during startup', async () => {
    const user = userEvent.setup();
    let resolveStore!: (value: unknown) => void;
    api.get.mockImplementation((url: string) => url.includes('service-categories')
      ? Promise.resolve({data: {data: []}})
      : new Promise(resolve => { resolveStore = resolve; }));
    mountPage('/dashboard/services/new');
    await user.type(titleInput(), 'Keep on empty');
    await act(async () => resolveStore({data: {data: []}}));
    expect(await screen.findByText('Create a storefront first')).toBeTruthy();
    expect(titleInput().value).toBe('Keep on empty');
    expect(screen.getByRole('button', {name: 'Publish service'}).hasAttribute('disabled')).toBe(true);
    await pressSaveShortcut();
    expect(api.post).not.toHaveBeenCalled();
  });

  test('pending categories do not block service hydration and Retry keeps edits', async () => {
    const user = userEvent.setup();
    let rejectCategories!: (reason: unknown) => void;
    let categoryCalls = 0;
    api.get.mockImplementation((url: string) => {
      if (url.includes('service-categories')) {
        categoryCalls++;
        return categoryCalls === 1
          ? new Promise((_, reject) => { rejectCategories = reject; })
          : Promise.resolve({data: {data: [{id: 1, name: 'Design', subcategories: []}]}});
      }
      return Promise.resolve({data: {data: url.startsWith('/api/v1/services/') ? serverService : stores}});
    });
    mountPage('/dashboard/services/3/edit');
    await waitForForm();
    expect(titleInput().value).toBe(serverService.title);
    expect(categoryCalls).toBe(1);
    await user.clear(titleInput());
    await user.type(titleInput(), 'Keep this edit');
    await act(async () => rejectCategories(new Error('Category outage')));
    expect(await screen.findByText('Categories could not load. Other fields are still available.')).toBeTruthy();
    await user.click(screen.getByRole('button', {name: 'Retry categories'}));
    await waitFor(() => expect(categoryCalls).toBe(2));
    expect(titleInput().value).toBe('Keep this edit');
    expect(api.get.mock.calls.filter(([url]) => url === '/api/v1/services/3')).toHaveLength(1);
  });

  test('malformed storefront response is an error, not an empty account', async () => {
    api.get.mockImplementationOnce(async () => ({data: {unexpected: []}}));
    mountPage('/dashboard/services/new');
    expect(await screen.findByText('Unable to load service')).toBeTruthy();
    expect(screen.queryByText('Create a storefront first')).toBeNull();
  });

  test('leaving with unsaved edits prompts and Stay keeps the form', async () => {
    const user = userEvent.setup();
    const router = mountPage('/dashboard/services/new');
    await waitForForm();
    await user.type(titleInput(), 'Unsaved consulting');
    await act(async () => { await router.navigate('/dashboard/services'); });
    expect(await screen.findByText('You have unsaved changes')).toBeTruthy();
    await user.click(screen.getByRole('button', {name: 'Stay here'}));
    expect(titleInput().value).toBe('Unsaved consulting');
    expect(router.state.location.pathname).toBe('/dashboard/services/new');
  });

  test('description validation focuses and names the actual editable control', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/3/edit');
    await waitForForm();
    const editor = await screen.findByRole('textbox', {name: 'Description'});
    expect(editor.getAttribute('contenteditable')).toBe('true');
    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));
    api.put.mockRejectedValueOnce(new AxiosError(
      'Request failed with status code 422', 'ERR_BAD_REQUEST', undefined, undefined,
      {status: 422, data: {message: 'The given data was invalid.', errors: {description: ['Description is invalid.']}},
        statusText: 'Unprocessable Content', headers: {}, config: {} as never},
    ));
    await user.click(screen.getByRole('button', {name: 'Save draft'}));
    expect(await screen.findByText('Description is invalid.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(editor));
    expect(editor.getAttribute('aria-invalid')).toBe('true');
    expect(editor.getAttribute('aria-describedby')).toBe('description-error');
  });

  test('save response cannot overwrite a newer local field', async () => {
    const user = userEvent.setup();
    let finish!: (value: unknown) => void;
    api.put.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    mountPage('/dashboard/services/3/edit');
    await waitForForm();
    await user.clear(titleInput());
    await user.type(titleInput(), 'Before save');
    await user.click(screen.getByRole('button', {name: 'Save draft'}));
    expect(titleInput().closest('[role="tabpanel"]')?.hasAttribute('inert')).toBe(true);
    // jsdom does not enforce inert. Drive a late update to verify the
    // response reconciliation independently of browser interaction blocking.
    await user.clear(titleInput());
    await user.type(titleInput(), 'Later edit');
    await act(async () => finish({data: {data: {...serverService, title: 'Before save'}}}));
    expect(titleInput().value).toBe('Later edit');
    expect(titleInput().closest('[role="tabpanel"]')?.hasAttribute('inert')).toBe(false);
    await pressSaveShortcut();
    expect(api.put.mock.calls[1][1]).toMatchObject({title: 'Later edit'});
  });
});

describe('saving', () => {
  test('invalid package values are blocked before lossy payload conversion', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();
    await user.type(titleInput(), 'Consulting');
    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));
    await user.click(screen.getByRole('switch', {name: 'Enable Basic package'}));

    const delivery = screen.getByRole('textbox', {name: 'Delivery days'});
    await user.type(delivery, '-1');
    await user.click(screen.getByRole('button', {name: 'Save draft'}));

    expect(api.post).not.toHaveBeenCalled();
    expect(api.put).not.toHaveBeenCalled();
    expect(delivery).toHaveProperty('value', '-1');
    expect(
      screen.getByText('Delivery days must be a whole number from 0 to 365.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('tab', {name: 'Packages & settings'}).getAttribute('aria-selected'),
    ).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(delivery));
  });

  test('editing a tier price clears its indexed server validation error', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();
    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));
    await user.click(screen.getByRole('switch', {name: 'Enable Basic package'}));

    api.post.mockRejectedValueOnce(
      new AxiosError(
        'Request failed with status code 422',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        {
          status: 422,
          data: {
            message: 'The given data was invalid.',
            errors: {'packages.0.price_cents': ['Choose another package price.']},
          },
          statusText: 'Unprocessable Content',
          headers: {},
          config: {} as never,
        },
      ),
    );

    await user.click(screen.getByRole('button', {name: 'Save draft'}));
    expect(await screen.findByText('Choose another package price.')).toBeTruthy();

    const price = screen.getByRole('textbox', {name: 'Price'});
    await user.type(price, '299');

    expect(screen.queryByText('Choose another package price.')).toBeNull();
  });

  test('indexed skills validation opens Details and shows the error on Skills', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();
    await user.type(titleInput(), 'Brand strategy');
    await user.type(screen.getByRole('textbox', {name: 'Skills'}), 'A very long skill name that exceeds the server limit');
    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));

    api.post.mockRejectedValueOnce(
      new AxiosError(
        'Request failed with status code 422',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        {
          status: 422,
          data: {
            message: 'The given data was invalid.',
            errors: {'skills.0': ['Each skill may not be greater than 40 characters.']},
          },
          statusText: 'Unprocessable Content',
          headers: {},
          config: {} as never,
        },
      ),
    );

    await user.click(screen.getByRole('button', {name: 'Publish service'}));

    await waitFor(() =>
      expect(
        screen.getByRole('tab', {name: 'Details & media'}).getAttribute('aria-selected'),
      ).toBe('true'),
    );
    expect(screen.getByText('Each skill may not be greater than 40 characters.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById('skills')));
  }, 15_000);

  test('gallery validation opens Details & media and shows the error on the gallery field', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();
    await user.type(titleInput(), 'Portfolio review');
    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));

    api.post.mockRejectedValueOnce(
      new AxiosError(
        'Request failed with status code 422',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        {
          status: 422,
          data: {
            message: 'The given data was invalid.',
            errors: {'gallery_file_entry_ids.0': ['Select an image from this workspace.']},
          },
          statusText: 'Unprocessable Content',
          headers: {},
          config: {} as never,
        },
      ),
    );

    await user.click(screen.getByRole('button', {name: 'Publish service'}));

    await waitFor(() =>
      expect(
        screen.getByRole('tab', {name: 'Details & media'}).getAttribute('aria-selected'),
      ).toBe('true'),
    );
    expect(screen.getByText('Select an image from this workspace.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById('gallery')));
  });

  test('server URL validation opens Details & media and focuses the invalid field', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();
    await user.type(titleInput(), 'Consulting with demo');
    await user.click(screen.getByRole('tab', {name: 'Packages & settings'}));

    api.post.mockRejectedValueOnce(
      new AxiosError(
        'Request failed with status code 422',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        {
          status: 422,
          data: {
            message: 'The given data was invalid.',
            errors: {video_url: ['Enter a valid video URL.']},
          },
          statusText: 'Unprocessable Content',
          headers: {},
          config: {} as never,
        },
      ),
    );

    await user.click(screen.getByRole('button', {name: 'Publish service'}));

    await waitFor(() =>
      expect(
        screen.getByRole('tab', {name: 'Details & media'}).getAttribute('aria-selected'),
      ).toBe('true'),
    );
    expect(screen.getByText('Enter a valid video URL.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById('video_url')));
  });

  test('rapid keyboard shortcuts cannot create duplicate services while saving', async () => {
    mountPage('/dashboard/services/new');
    await waitForForm();

    let finishRequest: ((value: {data: {data: CreatorServiceResource}}) => void) | undefined;
    api.post.mockImplementation(() => new Promise(resolve => {
      finishRequest = resolve;
    }));

    await act(async () => {
      const event = () => new KeyboardEvent('keydown', {
        key: 's', metaKey: true, bubbles: true, cancelable: true,
      });
      window.dispatchEvent(event());
      window.dispatchEvent(event());
    });

    expect(api.post).toHaveBeenCalledTimes(1);
    await act(async () => {
      finishRequest?.({data: {data: serverService}});
    });
  });

  test('uncertain create recovery uses link semantics without Base UI button warnings', async () => {
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mountPage('/dashboard/services/new');
    await waitForForm();
    api.post.mockRejectedValueOnce(new Error('Connection ended after submission'));

    await user.click(screen.getByRole('button', {name: 'Save draft'}));
    const recoveryAction = await screen.findByRole('button', {name: 'Check My Services'});
    expect(recoveryAction.tagName).toBe('A');
    expect(recoveryAction.getAttribute('href')).toBe('/dashboard/services');

    const messages = errorSpy.mock.calls.flat().map(String);
    expect(messages.some(message => message.includes('expected a native <button>'))).toBe(false);
  });

  test('unknown create response blocks a second POST and preserves the unsaved form', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();
    await user.type(titleInput(), 'Network uncertainty service');
    api.post.mockRejectedValueOnce(new Error('Connection ended after submission'));

    await user.click(screen.getByRole('button', {name: 'Save draft'}));
    expect(await screen.findByText(/We could not confirm whether the service was created/)).toBeTruthy();
    const recoveryAction = screen.getByRole('button', {name: 'Check My Services'});
    expect(recoveryAction.tagName).toBe('A');
    expect(recoveryAction.getAttribute('href')).toBe('/dashboard/services');
    expect(titleInput().value).toBe('Network uncertainty service');
    expect(screen.getByRole('button', {name: 'Save draft'}).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', {name: 'Publish service'}).hasAttribute('disabled')).toBe(true);

    await pressSaveShortcut();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.put).not.toHaveBeenCalled();
  });

  test('a successful create response missing its ID is not retried blindly', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();
    api.post.mockResolvedValueOnce({data: {data: {status: 'draft'}}});

    await user.click(screen.getByRole('button', {name: 'Save draft'}));
    expect(await screen.findByText(/We could not confirm whether the service was created/)).toBeTruthy();
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', {name: 'Save draft'}).hasAttribute('disabled')).toBe(true);
  });

  test('Cmd+S PUTs the loaded service in edit mode', async () => {
    mountPage('/dashboard/services/3/edit');
    await waitForForm();

    await pressSaveShortcut();

    await waitFor(() => expect(api.put).toHaveBeenCalled());
    expect(api.put.mock.calls[0][0]).toBe('/api/v1/services/3');
    // Editing never creates a second service.
    expect(api.post).not.toHaveBeenCalled();
    expect(api.put.mock.calls[0][1]).toMatchObject({
      title: 'Brand identity sprint',
      status: 'draft',
      store_id: 7,
    });
  });

  test('Cmd+S POSTs a new service in create mode', async () => {
    mountPage('/dashboard/services/new');
    await waitForForm();

    await pressSaveShortcut();

    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post.mock.calls[0][0]).toBe('/api/v1/services');
    expect(api.post.mock.calls[0][1]).toMatchObject({status: 'draft'});
    // There is no id to update yet.
    expect(api.put).not.toHaveBeenCalled();
  });

  test('publishing without a title is blocked and the error lands on the field', async () => {
    const user = userEvent.setup();
    mountPage('/dashboard/services/new');
    await waitForForm();

    await user.click(screen.getByRole('button', {name: 'Publish service'}));

    expect(screen.getByText('A title is required.')).toBeTruthy();
    // The concise title example stays in the field itself, next to the error.
    expect(titleInput().getAttribute('placeholder')).toBe('Logo design');
    expect(titleInput().getAttribute('aria-invalid')).toBe('true');
    expect(api.post).not.toHaveBeenCalled();
  });
});
