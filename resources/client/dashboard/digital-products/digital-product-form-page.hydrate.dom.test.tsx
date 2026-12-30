/**
 * @vitest-environment jsdom
 *
 * T2 — the edit page used to fetch the product on *every* creation-context
 * render (`actions` is rebuilt by the context memo whenever `state` changes),
 * so each hydration re-triggered a refetch, which re-hydrated the form and
 * wiped typed input within one round trip (browser-proven: 568 GETs / 8s).
 *
 * These tests pin the fix: the product is fetched exactly once per productId,
 * typed input survives context re-renders, and the approved→draft banner only
 * appears after a real edit — never as a load-time flash.
 */
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {AxiosError} from 'axios';
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {createMemoryRouter, RouterProvider} from 'react-router';
import {beforeAll, beforeEach, describe, expect, test, vi} from 'vitest';
import {useBootstrapDataStore} from '@ui/bootstrap-data/bootstrap-data-store';
import {toast} from '@ui/toast/toast';
import {Component} from './digital-product-form-page';

// jsdom has no layout: ProseMirror queries Range rects while its view mounts
// (same stub as creator-about-editor.dom.test.tsx).
beforeAll(() => {
  // Base UI's dropdown ScrollArea checks the Web Animations API after opening.
  // Browsers implement it; jsdom doesn't, so avoid delayed unhandled timeouts.
  if (!Element.prototype.getAnimations) {
    Object.defineProperty(Element.prototype, 'getAnimations', {
      configurable: true,
      value: () => [],
    });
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

const h = vi.hoisted(() => {
  type PendingRequest = {
    url: string;
    resolve: (value: unknown) => void;
    reject: (reason?: unknown) => void;
  };

  const pending: PendingRequest[] = [];

  return {
    pending,
    itemUrls: [] as string[],
    mutationCalls: 0,
    submitCalls: 0,
    putCalls: 0,
    submitError: null as Error | null,
    submitBarrier: null as Promise<void> | null,
    updatedProduct: null as unknown,
    storefrontGetCount: 0,
    storefrontFail: false,
    storefrontRecords: [] as {id: number; name: string; short_url?: string}[],
    get(url: string): Promise<unknown> {
      if (url.startsWith('/api/v1/items/')) {
        this.itemUrls.push(url);
        return new Promise((resolve, reject) => {
          pending.push({url, resolve, reject});
        });
      }
      if (url.startsWith('/api/v1/biolinks')) {
        this.storefrontGetCount++;
        return this.storefrontFail
          ? Promise.reject(new Error('Synthetic Storefront list outage'))
          : Promise.resolve({data: {data: this.storefrontRecords}});
      }
      return Promise.resolve({data: {data: []}});
    },
    get itemGetCount() {
      return this.itemUrls.length;
    },
    reset() {
      this.itemUrls.length = 0;
      pending.length = 0;
      this.mutationCalls = 0;
      this.submitCalls = 0;
      this.putCalls = 0;
      this.submitError = null;
      this.submitBarrier = null;
      this.updatedProduct = null;
      this.storefrontGetCount = 0;
      this.storefrontFail = false;
      this.storefrontRecords = [];
    },
    /** Complete every in-flight product request with the server payload. */
    resolvePendingItems(product: unknown) {
      const inFlight = pending.splice(0, pending.length);
      inFlight.forEach(request => {
        if (request.url.startsWith('/api/v1/items/')) {
          request.resolve({data: {data: product}});
        } else {
          request.resolve({data: {data: []}});
        }
      });
      return inFlight.length;
    },
    /** Resolve ONLY the pending request for this item URL (out-of-order
     *  responses: the stale-response guard test). */
    resolveItem(url: string, product: unknown) {
      const idx = pending.findIndex(request => request.url === url);
      if (idx === -1) return false;
      const [request] = pending.splice(idx, 1);
      request.resolve({data: {data: product}});
      return true;
    },
  };
});

vi.mock('@common/http/query-client', async () => {
  const {QueryClient} = await import('@tanstack/react-query');
  return {
    queryClient: new QueryClient({defaultOptions: {queries: {retry: false}}}),
    apiClient: {
      get: (url: string) => h.get(url),
      post: (url: string) => {
        h.mutationCalls++;
        if (url.endsWith('/submit')) {
          h.submitCalls++;
          if (h.submitBarrier) {
            return h.submitBarrier.then(() => {
              if (h.submitError) throw h.submitError;
              return {data: {data: h.updatedProduct ?? {}}};
            });
          }
          if (h.submitError) return Promise.reject(h.submitError);
        }
        return Promise.resolve({data: {data: h.updatedProduct ?? {}}});
      },
      put: () => {
        h.mutationCalls++;
        h.putCalls++;
        return Promise.resolve({data: {data: h.updatedProduct ?? {}}});
      },
      delete: () => Promise.resolve({data: {data: {}}}),
      request: () => Promise.resolve({data: {data: {}}}),
    },
  };
});

const serverProduct = {
  id: 1,
  title: 'Ethiopian Coffee Ritual Field Guide',
  description: 'Server description',
  price_cents: 1500,
  currency: 'etb',
  status: 'approved',
  type: 'digital',
  cover: null,
  cover_file_entry_id: null,
  files: [{id: 5, name: 'guide.pdf', file_size: 2048, extension: 'pdf'}],
  biolink_ids: [] as number[],
};

beforeEach(() => {
  h.reset();
});

function mount(recoveryErrors?: Record<string, string>) {
  const router = createMemoryRouter(
    [{path: '/dashboard/items/:productId/edit', element: <Component />}],
    {
      initialEntries: recoveryErrors ? [{
        pathname: '/dashboard/items/1/edit',
        state: {
          productSubmissionRecovery: 'failed',
          productSubmissionErrors: recoveryErrors,
        },
      }] : ['/dashboard/items/1/edit'],
    },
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

async function flushTasks(iterations = 4) {
  await act(async () => {
    for (let i = 0; i < iterations; i++) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  });
}

/** Resolve the pending product request and wait for the hydrated form. */
async function loadProduct(product = serverProduct) {
  await waitFor(() => expect(h.itemGetCount).toBe(1));
  await act(async () => {
    h.resolvePendingItems(product);
  });
  const input = (await screen.findByRole('textbox', {
    name: /product title/i,
  })) as HTMLInputElement;
  expect(input.value).toBe(product.title);
  return input;
}

test('failed submission after a confirmed draft save keeps the save and field errors visible', async () => {
  const user = userEvent.setup();
  h.updatedProduct = {...serverProduct, status: 'draft', title: 'Edited guide'};
  h.submitError = new AxiosError(
    'Synthetic rejected submit',
    'ERR_BAD_REQUEST',
    undefined,
    undefined,
    {
      status: 422,
      data: {errors: {title: ['Please correct the title before review.']}},
      statusText: 'Unprocessable Content',
      headers: {},
      config: {} as never,
    },
  );
  mount();
  const titleInput = await loadProduct({...serverProduct, status: 'draft'});
  fireEvent.change(titleInput, {target: {value: 'Edited guide'}});
  let releaseSubmit!: () => void;
  h.submitBarrier = new Promise<void>(resolve => { releaseSubmit = resolve; });

  // jsdom does not enforce native inert, and can focus inputs during UI
  // registration that a real browser cannot. Model both constraints:
  // reject focus while inert and let the first post-commit attempt miss.
  const attempts: boolean[] = [];
  const nativeFocus = HTMLInputElement.prototype.focus;
  const focusSpy = vi.spyOn(HTMLInputElement.prototype, 'focus').mockImplementation(
    function (this: HTMLInputElement, options?: FocusOptions) {
      if (this.id === 'product-title' && this.getAttribute('aria-invalid') === 'true') {
        const inert = Boolean(this.closest('[inert]'));
        attempts.push(inert);
        if (inert || attempts.length === 1) return;
      }
      nativeFocus.call(this, options);
    },
  );

  try {
    await user.click(screen.getByRole('button', {name: 'Submit for review'}));
    await waitFor(() => expect(h.submitCalls).toBe(1));
    expect(document.getElementById('product-title')?.closest('[inert]')).toBeTruthy();
    await act(async () => releaseSubmit());

    expect(await screen.findByText('Draft saved, but submission failed. Fix the issue and try again.')).toBeTruthy();
    expect(await screen.findByText('Draft saved')).toBeTruthy();
    expect(screen.queryByText('Unsaved changes')).toBeNull();
    expect(await screen.findByText('Please correct the title before review.')).toBeTruthy();
    expect(h.putCalls).toBe(1);
    expect(h.submitCalls).toBe(1);
    const invalidTitle = screen.getByRole('textbox', {name: /product title/i});
    expect(invalidTitle.getAttribute('aria-invalid')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(invalidTitle));
    expect(attempts.length).toBeGreaterThanOrEqual(2);
    expect(attempts).not.toContain(true);
  } finally {
    releaseSubmit();
    focusSpy.mockRestore();
  }
});


test('recovered saved draft focuses the first invalid title after hydration instead of opening SEO', async () => {
  mount({title: 'Correct the recovered title.', seo_title: 'Correct the search title.'});
  await waitFor(() => expect(h.itemGetCount).toBe(1));
  expect(document.activeElement?.id).not.toBe('product-title');

  const title = await loadProduct({...serverProduct, status: 'draft'});
  expect(await screen.findByText('Correct the recovered title.')).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(title));
  expect(screen.queryByRole('dialog', {name: 'Search and sharing'})).toBeNull();
});

test('rejected submission focuses an invalid SEO field in the opened dialog', async () => {
  h.updatedProduct = {...serverProduct, status: 'draft'};
  h.submitError = new AxiosError(
    'Synthetic rejected SEO',
    'ERR_BAD_REQUEST',
    undefined,
    undefined,
    {
      status: 422,
      data: {errors: {seo_title: ['Correct the search title.']}},
      statusText: 'Unprocessable Content',
      headers: {},
      config: {} as never,
    },
  );
  mount();
  await loadProduct({...serverProduct, status: 'draft'});
  await userEvent.click(screen.getByRole('button', {name: 'Submit for review'}));

  expect(await screen.findByRole('dialog', {name: 'Search and sharing'})).toBeTruthy();
  expect(await screen.findByText('Correct the search title.')).toBeTruthy();
  const searchTitle = screen.getByRole('textbox', {name: 'Search title'});
  await waitFor(() => expect(document.activeElement).toBe(searchTitle));
  expect(h.putCalls).toBe(1);
  expect(h.submitCalls).toBe(1);
});

test('legacy currency conversion points to the price without making a save request', async () => {
  mount();
  await loadProduct({...serverProduct, status: 'draft', currency: 'usd'});
  await userEvent.click(screen.getByRole('button', {name: 'Save draft'}));
  expect(await screen.findByText('Enter the correct ETB price and confirm the currency conversion before saving this product.')).toBeTruthy();
  await waitFor(() => expect(document.activeElement?.id).toBe('product-price'));
  expect(h.putCalls).toBe(0);
});

test('validation focus stops retrying when its control stays unavailable', async () => {
  const originalGet = document.getElementById.bind(document);
  let unavailable = true;
  let misses = 0;
  const lookup = vi.spyOn(document, 'getElementById').mockImplementation(id => {
    const field = originalGet(id);
    if (unavailable && id === 'product-title' && field?.getAttribute('aria-invalid') === 'true') {
      misses++;
      return null;
    }
    return field;
  });

  try {
    mount({title: 'Correct the recovered title.'});
    await waitFor(() => expect(h.itemGetCount).toBe(1));
    await act(async () => { h.resolvePendingItems({...serverProduct, status: 'draft'}); });
    expect(await screen.findByText('Correct the recovered title.')).toBeTruthy();
    await waitFor(() => expect(misses).toBeGreaterThan(0));
    // A temporarily unregistered or removed field must not cause focus to
    // be stolen long after the error was announced.
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 650)); });
    const completedMisses = misses;
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 80)); });
    expect(misses).toBe(completedMisses);
    unavailable = false;
    const save = screen.getByRole('button', {name: 'Save draft'});
    save.focus();
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 80)); });
    expect(document.activeElement).toBe(save);
  } finally {
    lookup.mockRestore();
  }
});

test('a 503 after a draft save is uncertain, not a confirmed failed submission', async () => {
  const user = userEvent.setup();
  h.updatedProduct = {...serverProduct, status: 'draft'};
  h.submitError = new AxiosError(
    'Synthetic unavailable',
    'ERR_BAD_RESPONSE',
    undefined,
    undefined,
    {
      status: 503,
      data: {message: 'Synthetic unavailable'},
      statusText: 'Service Unavailable',
      headers: {},
      config: {} as never,
    },
  );
  mount();
  await loadProduct({...serverProduct, status: 'draft'});
  await user.click(screen.getByRole('button', {name: 'Submit for review'}));

  expect(await screen.findByText('Draft saved, but we could not confirm submission. Check My Items before submitting again.')).toBeTruthy();
  await waitFor(() => expect((screen.getByRole('button', {name: 'Submit for review'}) as HTMLButtonElement).disabled).toBe(true));
  expect(h.putCalls).toBe(1);
  expect(h.submitCalls).toBe(1);
});

test('unknown submit result blocks another mutation and offers accessible reconciliation', async () => {
  const user = userEvent.setup();
  h.updatedProduct = {...serverProduct, status: 'draft'};
  h.submitError = new AxiosError('Synthetic network failure', 'ERR_NETWORK');
  mount();
  await loadProduct({...serverProduct, status: 'draft'});
  await user.click(screen.getByRole('button', {name: 'Submit for review'}));

  expect(await screen.findByText('Draft saved, but we could not confirm submission. Check My Items before submitting again.')).toBeTruthy();
  await waitFor(() => {
    expect((screen.getByRole('button', {name: 'Submit for review'}) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', {name: 'Save draft'}) as HTMLButtonElement).disabled).toBe(true);
  });
  expect(screen.getByRole('link', {name: 'Check My Items'})).toBeTruthy();
  expect(h.putCalls).toBe(1);
  expect(h.submitCalls).toBe(1);
});

test('Storefront outage remains recoverable and does not discard existing placement', async () => {
  const user = userEvent.setup();
  h.storefrontFail = true;
  mount();
  await loadProduct({...serverProduct, biolink_ids: [42]});

  expect(await screen.findByText(/Unable to load Storefronts\. Your product can still be saved or submitted\./)).toBeTruthy();
  expect(screen.queryByText(/Create a Storefront later if you want to display it there/)).toBeNull();
  expect((screen.getByRole('button', {name: 'Save draft'}) as HTMLButtonElement).disabled).toBe(false);
  expect(h.itemGetCount).toBe(1);
  expect(h.storefrontGetCount).toBe(1);

  h.storefrontFail = false;
  h.storefrontRecords = [{id: 42, name: 'My Existing Storefront', short_url: 'my-store'}];
  await user.click(screen.getByRole('button', {name: 'Retry Storefront loading'}));
  const placement = await screen.findByRole('checkbox', {name: 'My Existing Storefront'});
  expect(screen.queryByText(/Unable to load Storefronts/)).toBeNull();
  expect(screen.queryByRole('button', {name: 'Choose Storefronts'})).toBeNull();
  expect(placement.getAttribute('aria-checked')).toBe('true');
  await user.click(placement);
  expect(placement.getAttribute('aria-checked')).toBe('false');
  await user.click(placement);
  expect(placement.getAttribute('aria-checked')).toBe('true');
  expect(h.itemGetCount).toBe(1); // A retry must not rehydrate the product or lose edits.
  expect(h.storefrontGetCount).toBe(2);
});

test('Storefront dropdown preserves multi-selection and uses no inline checkboxes', async () => {
  const user = userEvent.setup();
  h.storefrontRecords = [
    {id: 42, name: 'Main Store', short_url: 'main-store'},
    {id: 43, name: 'Books Store', short_url: 'books-store'},
  ];
  mount();
  await loadProduct({...serverProduct, status: 'draft', biolink_ids: [42]});

  const trigger = await screen.findByRole('button', {name: 'Choose Storefronts'});
  expect(trigger.textContent).toContain('1 selected');
  expect(screen.queryByRole('checkbox', {name: /Main Store/})).toBeNull();
  await user.click(trigger);
  expect((await screen.findByRole('menuitemcheckbox', {name: /Main Store/})).getAttribute('aria-checked')).toBe('true');
  await user.click(await screen.findByRole('menuitemcheckbox', {name: /Books Store/}));
  expect(await screen.findByText('2 selected')).toBeTruthy();

  // The dropdown does not replace the existing array-based placement model.
  if (!screen.queryByRole('menuitemcheckbox', {name: /Main Store/})) {
    await user.click(trigger);
  }
  expect((await screen.findByRole('menuitemcheckbox', {name: /Main Store/})).getAttribute('aria-checked')).toBe('true');
  expect((await screen.findByRole('menuitemcheckbox', {name: /Books Store/})).getAttribute('aria-checked')).toBe('true');
});

test('a successful empty Storefront lookup is not misrepresented as an outage', async () => {
  mount();
  await loadProduct();
  expect(await screen.findByText(/Create a Storefront later if you want to display it there/)).toBeTruthy();
  expect(screen.queryByRole('button', {name: 'Retry Storefront loading'})).toBeNull();
  expect(h.storefrontGetCount).toBe(1);
});

test('fetches the product exactly once and typed input survives context re-renders', async () => {
  const user = userEvent.setup();
  mount();

  const input = await loadProduct();

  // Every keystroke re-renders the creation context (new `state` → new
  // `actions` object). Before the fix each of those re-renders refetched the
  // product and re-hydrated the form, so the draft below was wiped.
  await user.clear(input);
  await user.type(input, 'MY DRAFT TITLE');

  // Let any (buggy) follow-up request complete, so a revert would be visible.
  await flushTasks();
  await act(async () => {
    h.resolvePendingItems(serverProduct);
  });
  await flushTasks();

  expect(h.itemGetCount).toBe(1);
  expect(input.value).toBe('MY DRAFT TITLE');
});

test('approved-update review banner never flashes on load and stays after a real edit', async () => {
  const user = userEvent.setup();
  mount();

  const input = await loadProduct();

  // Loading never sets `dirty`, so the moderation banner must not flash while
  // the page hydrates (it used to appear and vanish with every refetch).
  expect(
    screen.queryByText(/Changes to approved products may require review\. The published version remains available during review\./i),
  ).toBeNull();

  await user.type(input, '!');

  // Complete any stale refetch: it must neither revert the input nor clear
  // the dirty flag that the banner is conditioned on.
  await flushTasks();
  await act(async () => {
    h.resolvePendingItems(serverProduct);
  });
  await flushTasks();

  expect(input.value).toBe(`${serverProduct.title}!`);
  expect(
    screen.getByText(/Changes to approved products may require review\. The published version remains available during review\./i),
  ).toBeTruthy();
});

test('refetches when the productId changes', async () => {
  const router = mount();
  await loadProduct();

  await act(async () => {
    await router.navigate('/dashboard/items/2/edit');
  });

  await waitFor(() =>
    expect(h.itemUrls).toContain('/api/v1/items/2'),
  );
  expect(screen.queryByRole('textbox', {name: /product title/i})).toBeNull();
  expect((screen.getByRole('button', {name: /save draft/i}) as HTMLButtonElement).disabled).toBe(true);
});

test('disables editing and saving when an existing product cannot be loaded', async () => {
  mount();
  await waitFor(() => expect(h.itemGetCount).toBe(1));
  await act(async () => {
    h.pending.splice(0).forEach(request => request.reject(new Error('Load failed')));
  });

  expect(await screen.findByText('Load failed')).toBeTruthy();
  expect((screen.getByRole('button', {name: /save draft/i}) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', {name: /submit for review/i}) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole('textbox', {name: /product title/i})).toBeNull();
});

// P1-A: a 403 means the product belongs to another account or workspace.
// The raw Axios message explains nothing and Retry alone can never fix it.
test('a 403 on an existing product names the ownership problem, not the raw error', async () => {
  mount();
  await waitFor(() => expect(h.itemGetCount).toBe(1));
  await act(async () => {
    h.pending.splice(0).forEach(request =>
      request.reject({response: {status: 403}} as unknown as Error),
    );
  });

  expect(
    await screen.findByText('This product belongs to another account or workspace'),
  ).toBeTruthy();
  expect(screen.queryByText(/Request failed with status code 403/)).toBeNull();
  // Edit URL, so the title says Edit — never "Create digital product".
  expect(screen.getByRole('heading', {name: 'Edit digital product'})).toBeTruthy();
  // No user/workspace is seeded in this harness, so the generic sentence
  // renders; the named sentence is the same branch with both present.
  expect(
    screen.getByText("This product belongs to a different account or workspace, so it can't be opened here."),
  ).toBeTruthy();
  expect(screen.getByRole('link', {name: 'Open My Products'})).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Switch account'})).toBeTruthy();
  expect((screen.getByRole('button', {name: /save draft/i}) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole('textbox', {name: /product title/i})).toBeNull();
});

// P1-E: autosave persists a file-less draft and used to report it as a
// plain "Draft saved". The page now names the defect instead.
test('an autosaved draft missing its file warns instead of a plain saved state', async () => {
  const user = userEvent.setup();
  mount();
  const input = await loadProduct({...serverProduct, status: 'draft', files: []});
  await user.type(input, '!');

  expect(
    await screen.findByText(
      "This draft was saved, but it can't be submitted yet. Add one downloadable file in the Files section.",
      {},
      {timeout: 5000},
    ),
  ).toBeTruthy();
  expect(screen.getByText('Draft saved — file missing')).toBeTruthy();
}, 10_000);

// P1-F: saving an existing draft used to give no feedback at all.
test('manual save of an existing draft shows a success toast', async () => {
  const user = userEvent.setup();
  const toastSpy = vi.spyOn(toast, 'positive');
  try {
    // The save flow rejects a 2xx response without a usable ID, so the
    // mocked PUT must return the saved product (as the other save tests do).
    h.updatedProduct = {...serverProduct, status: 'draft'};
    mount();
    const input = await loadProduct({...serverProduct, status: 'draft'});
    await user.type(input, '!');
    await user.click(screen.getByRole('button', {name: 'Save draft'}));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith('Draft saved'));
  } finally {
    toastSpy.mockRestore();
  }
}, 10_000);

test('failed existing-product load can be retried without creating or saving a product', async () => {
  const user = userEvent.setup();
  mount();
  await waitFor(() => expect(h.itemGetCount).toBe(1));
  await act(async () => {
    h.pending.splice(0).forEach(request => request.reject(new Error('Synthetic product load outage')));
  });
  expect(await screen.findByText('Synthetic product load outage')).toBeTruthy();
  expect(screen.queryByRole('textbox', {name: /product title/i})).toBeNull();
  expect((screen.getByRole('button', {name: 'Save draft'}) as HTMLButtonElement).disabled).toBe(true);

  await user.click(screen.getByRole('button', {name: 'Retry loading product'}));
  await waitFor(() => expect(h.itemGetCount).toBe(2));
  await act(async () => { h.resolvePendingItems(serverProduct); });
  const title = await screen.findByRole('textbox', {name: /product title/i}) as HTMLInputElement;
  expect(title.value).toBe(serverProduct.title);
  expect(screen.queryByText('Synthetic product load outage')).toBeNull();
  expect(h.mutationCalls).toBe(0);
});

test('a stale response for a previous product never hydrates the current one', async () => {
  // P2 (T2 review): switching products while a request is still in flight —
  // product 1 resolves LAST and must be dropped, or it silently overwrites
  // the form (and the product record Save PUTs against).
  const router = mount();

  await waitFor(() => expect(h.itemGetCount).toBe(1));
  await act(async () => {
    await router.navigate('/dashboard/items/2/edit');
  });
  await waitFor(() => expect(h.itemGetCount).toBe(2));

  const second = {...serverProduct, id: 2, title: 'Second Product Title'};
  await act(async () => {
    expect(h.resolveItem('/api/v1/items/2', second)).toBe(true);
  });
  const input = (await screen.findByRole('textbox', {
    name: /product title/i,
  })) as HTMLInputElement;
  expect(input.value).toBe('Second Product Title');

  // Stale response arrives after the current one was applied.
  await act(async () => {
    expect(h.resolveItem('/api/v1/items/1', serverProduct)).toBe(true);
  });
  await flushTasks();

  expect(input.value).toBe('Second Product Title');
  expect(h.itemUrls).toEqual([
    '/api/v1/items/1',
    '/api/v1/items/2',
  ]);
});

test('ships exactly one h1, the page title', async () => {
  // Final-fix item 2: the header used to render SectionTitle as a plain
  // div, so the edit page shipped ZERO headings. It now renders the page
  // title as the one h1 (T7's `render={<h1 />}` mechanism).
  mount();
  await loadProduct();

  const h1s = Array.from(document.querySelectorAll('h1'));
  expect(h1s).toHaveLength(1);
  expect(h1s[0].textContent).toBe('Edit digital product');
  // The status badge lives inside SectionTitle, so the heading's accessible
  // name carries the title first ("Edit digital productApproved").
  expect(screen.getAllByRole('heading', {level: 1})).toHaveLength(1);
  expect(
    screen.getAllByRole('heading', {level: 1, name: /^Edit digital product/}),
  ).toHaveLength(1);
});

test('header action buttons carry an accessible name without their visible label', async () => {
  // crit3-A: below 640px the button text is `max-sm:hidden`, leaving
  // icon-only buttons — each still needs its own accessible name.
  mount();
  await loadProduct();

  const del = screen.getByRole('button', {name: 'Delete'});
  expect(del.getAttribute('aria-label')).toBe('Delete');
  const save = screen.getByRole('button', {name: 'Save draft'});
  expect(save.getAttribute('aria-label')).toBe('Save draft');
  const submit = screen.getByRole('button', {name: 'Submit for review'});
  expect(submit.getAttribute('aria-label')).toBe('Submit for review');
});

test('description editor is bordered as a field, not as a nested card', async () => {
  // crit3-B confirmed-real nested-cards hit: the TipTap wrapper shipped
  // `rounded-card-sm border border-border` (card tokens) inside the
  // section card. It is the Description field's control, so it wears the
  // same field tokens as the title/price inputs next to it.
  mount();
  await loadProduct();

  const editor = document.querySelector('.overflow-hidden.rounded-input');
  expect(editor).not.toBeNull();
  const className = editor!.getAttribute('class') ?? '';
  expect(className).toContain('border-input');
  expect(className).not.toContain('border-border');
  expect(className).not.toContain('rounded-card-sm');
});

test('renders accessible review status badges for non-draft products and omits them for drafts', async () => {
  const cases: Array<{
    status: string;
    has_pending_update?: boolean;
    label: string | null;
  }> = [
    {status: 'approved', label: 'Approved'},
    {
      status: 'approved',
      has_pending_update: true,
      label: 'Approved · update under review',
    },
    {status: 'pending_approval', label: 'In review'},
    {status: 'rejected', label: 'Needs changes'},
    {status: 'archived', label: 'Archived'},
    {status: 'draft', label: null},
  ];

  for (const item of cases) {
    h.reset();
    mount();
    await loadProduct({...serverProduct, ...item});
    if (item.label) {
      const badge = document.querySelector(`[aria-label="${item.label}"]`);
      expect(badge).not.toBeNull();
      expect(badge?.textContent).toContain(item.label);
    } else {
      expect(document.querySelector('[aria-label="Approved"]')).toBeNull();
      expect(document.querySelector('[aria-label="In review"]')).toBeNull();
    }
    cleanup();
  }
});

describe('no-file and below-minimum save guard', () => {
  test('save draft with no file shows an inline Files error and focuses it — nothing is saved', async () => {
    const user = userEvent.setup();
    mount();
    // Draft at ETB 15 with no minimum configured, so the only failure
    // is the missing downloadable file.
    await loadProduct({...serverProduct, status: 'draft', files: []});
    await user.click(screen.getByRole('button', {name: 'Save draft'}));

    await waitFor(() =>
      expect(document.getElementById('product-files-error')?.textContent).toBe(
        'Add one downloadable file before saving.',
      ),
    );
    await waitFor(() =>
      expect(document.activeElement?.id).toBe('product-files'),
    );
    expect(h.putCalls).toBe(0);
    cleanup();
  });

  test('save draft below the bootstrapped minimum blocks with the server wording and focuses the price', async () => {
    const user = userEvent.setup();
    useBootstrapDataStore.getState().mergeData({
      i18n: {active: 'en', locales: []},
      product_price_policy: {
        min_price_cents: 10000,
        max_price_cents: null,
        free_products_allowed: true,
      },
    } as never);
    try {
      mount();
      // ETB 10 with a file present: the only failure is the price.
      await loadProduct({...serverProduct, status: 'draft', price_cents: 1000});
      await user.click(screen.getByRole('button', {name: 'Save draft'}));

      await waitFor(() =>
        expect(document.getElementById('product-price-error')?.textContent).toBe(
          'The price must be at least ETB 100.00.',
        ),
      );
      await waitFor(() =>
        expect(document.activeElement?.id).toBe('product-price'),
      );
      expect(h.putCalls).toBe(0);
    } finally {
      useBootstrapDataStore.setState({data: null} as never);
    }
    cleanup();
  });
});
