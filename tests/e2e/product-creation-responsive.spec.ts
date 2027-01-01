import {expect, test, type Locator, type Page, type TestInfo} from '@playwright/test';
import {openProductPreview, selectCreatorStep} from './creator-steps-helper';
import {loginAsSeededCreator} from './creator-login-helper';

async function openProductPreviewWithKeyboard(page: Page): Promise<Locator> {
  const actions = page.getByRole('button', {name: 'Product actions'});
  const usesCourseSetupPage = new URL(page.url()).pathname.endsWith('/new/course');
  const usesMobileProductActions =
    !usesCourseSetupPage &&
    (await page.evaluate(() => window.matchMedia('(max-width: 1023px)').matches));
  if (usesMobileProductActions) {
    await expect(actions).toBeVisible();
    await actions.press('Enter');
    await page.getByRole('menuitem', {name: 'Preview', exact: true}).press('Enter');
    return actions;
  }

  const preview = page.getByRole('button', {name: 'Preview', exact: true});
  await preview.press('Enter');
  return preview;
}

/**
 * Read-only authenticated viewport evidence for all four creation types.
 * Run only against an explicitly configured isolated Linket test database:
 *
 * LINKET_ISOLATED_E2E=1 E2E_NO_SERVER=1 E2E_BASE_URL=https://linket.ddev.site \
 *   npx playwright test tests/e2e/product-creation-responsive.spec.ts
 *
 * Screenshots attach to Playwright's HTML report. No product is submitted,
 * saved, published, purchased or downloaded by these tests.
 */
/**
 * The app's login inputs are labelled but have no stable #email/#password
 * IDs. Use the actual accessible names observed in Playwright's RED trace.
 */
test('smoke: isolated creator can authenticate and open product picker', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires isolated test database and synthetic creator fixture',
  );
  await loginAsSeededCreator(page);
  await page.goto('/dashboard/items/new');
  await expect(page.getByRole('heading', {name: 'What are you selling?'})).toBeVisible();
});

async function verifyProductStageVisibility(
  page: Page,
  type: 'digital' | 'ebook' | 'audio' | 'course',
  details: string,
  section: string,
) {
  await expect(page.getByRole('heading', {name: details})).toBeVisible();
  await expect(page.getByRole('heading', {name: section})).toBeVisible();
  if (type !== 'course') {
    await selectCreatorStep(page, 'Files & sample', 2);
    await expect(page.getByRole('heading', {name: section})).toBeVisible();
    await selectCreatorStep(page, 'Details', 1);
  }
}

async function verifyCreationCover(page: Page) {
  const cover = page.getByRole('button', {name: /^(Cover image|Book cover|Cover artwork)$/});
  await expect(cover).toBeVisible();
  await expect(cover).toHaveAccessibleDescription(/16:9.*after crop/i);
  const dimensions = await cover.evaluate(node => {
    const rect = node.getBoundingClientRect();
    return {height: rect.height, left: rect.left, right: rect.right, viewport: window.innerWidth};
  });
  expect(dimensions.height).toBeGreaterThanOrEqual(112);
  expect(dimensions.height).toBeLessThanOrEqual(130);
  expect(dimensions.left).toBeGreaterThanOrEqual(0);
  expect(dimensions.right).toBeLessThanOrEqual(dimensions.viewport + 1);
}

async function verifyProductBreadcrumb(
  page: Page,
  heading: RegExp,
  type: string,
  width: number,
) {
  // The creator header is a compact breadcrumb, not a separate large
  // visible H1. Measure the actual current-page crumb and its container.
  const breadcrumb = page.locator('[data-slot="section-header"] [data-slot="breadcrumb"]');
  const currentPage = breadcrumb.locator('[data-slot="breadcrumb-page"]');
  await expect(breadcrumb).toBeVisible();
  if (width > 640) {
    await expect(
      breadcrumb.getByRole('link', {name: 'All products'})
        .or(breadcrumb.getByRole('button', {name: 'More breadcrumbs'}))
        .first(),
    ).toBeVisible();
  }
  await expect(currentPage).toHaveText(heading);
  if (width <= 375) {
    const clipping = await currentPage.evaluate(node => {
      const nav = node.closest('[data-slot="breadcrumb"]');
      if (!nav) throw new Error('Missing breadcrumb container');
      const label = node.getBoundingClientRect();
      const frame = nav.getBoundingClientRect();
      return {
        clippedByNav: Math.max(0, label.right - frame.right),
        textOverflow: getComputedStyle(node).textOverflow,
      };
    });
    // Ellipsis is intentional: a long title must not move the actions.
    expect(clipping.textOverflow).toBe('ellipsis');
    expect(clipping.clippedByNav, `${type} breadcrumb is clipped by header at ${width}px`)
      .toBeLessThanOrEqual(1);
  }
}

async function verifyNoProductOverflow(
  page: Page,
  type: string,
  width: number,
  testInfo: TestInfo,
) {
  const overflow = await page.evaluate(() =>
    Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
  );
  if (overflow > 1) {
    const offenders = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      return [...document.querySelectorAll<HTMLElement>('*')]
        .map(el => {
          const rect = el.getBoundingClientRect();
          return {
            tag: el.tagName.toLowerCase(),
            role: el.getAttribute('role'),
            slot: el.getAttribute('data-slot'),
            className: typeof el.className === 'string' ? el.className.slice(0, 170) : '',
            right: Math.round(rect.right),
            width: Math.round(rect.width),
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
            text: (el.textContent ?? '').replace(/\\s+/g, ' ').slice(0, 75),
          };
        })
        .filter(x => x.right > width + 1 && x.width > 0)
        .sort((a, b) => b.right - a.right)
        .slice(0, 18);
    });
    console.log('HORIZONTAL_OVERFLOW', JSON.stringify({type: type, viewport: width, overflow, offenders}));
    const overflowCapture = testInfo.outputPath(`${type}-${width}px-overflow.png`);
    await page.screenshot({path: overflowCapture, fullPage: true});
    await testInfo.attach(`${type} mobile overflow ${width}px`, {
      path: overflowCapture,
      contentType: 'image/png',
    });
  }
  expect(overflow, `${type} must not overflow at ${width}px`).toBeLessThanOrEqual(1);
}

const productCreationViewports = [
  {name: 'reflow-320', width: 320, height: 900},
  {name: 'mobile-small', width: 360, height: 800},
  {name: 'mobile', width: 375, height: 812},
  // UX-34 / Notion QA matrix: cover larger phones as well as compact 360/375px screens.
  {name: 'mobile-large', width: 430, height: 932},
  {name: 'zoom-200pct-equivalent', width: 720, height: 900},
  {name: 'tablet', width: 768, height: 1024},
  {name: 'tablet-wide', width: 1024, height: 768},
  {name: 'desktop', width: 1440, height: 900},
] as const;

const productCreationTypes = [
  {
    type: 'digital',
    heading: /create digital product/i,
    details: 'Product details',
    section: 'Files buyers receive',
  },
  {
    type: 'ebook',
    heading: /create e-book/i,
    details: 'Book information',
    section: 'Book files',
  },
  {
    type: 'audio',
    heading: /create audio/i,
    details: 'Audio information',
    section: 'Full audio files',
  },
  {
    type: 'course',
    heading: /create course/i,
    details: 'Course details',
    section: 'About Course',
  },
] as const;

async function verifyProductCreationAtViewport(
  page: Page,
  viewport: (typeof productCreationViewports)[number],
  testInfo: TestInfo,
) {
  await page.setViewportSize({width: viewport.width, height: viewport.height});
  await loginAsSeededCreator(page);

  await page.goto('/dashboard/items/new');
  await expect(page.getByRole('heading', {name: 'What are you selling?'})).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(4);
  await expect(page.getByRole('button', {name: 'Continue'})).toBeDisabled();
  const pickerCapture = testInfo.outputPath(`type-picker-${viewport.width}px.png`);
  await page.screenshot({path: pickerCapture, fullPage: true});
  await testInfo.attach(`type picker ${viewport.width}px`, {
    path: pickerCapture,
    contentType: 'image/png',
  });

  for (const item of productCreationTypes) {
    await page.goto(`/dashboard/items/new/${item.type}`);
    const heading = page.getByRole('heading', {name: item.heading, level: 1});
    await expect(heading).toBeVisible();
    await verifyProductStageVisibility(page, item.type, item.details, item.section);
    await verifyCreationCover(page);

    await verifyProductBreadcrumb(page, item.heading, item.type, viewport.width);
    await verifyNoProductOverflow(page, item.type, viewport.width, testInfo);

    if (item.type === 'course' && viewport.width <= 430) {
      const bold = page.getByRole('button', {name: 'Bold', exact: true});
      await expect(bold).toBeAttached();
      const toolbar = bold.locator('..');
      await expect(toolbar).toHaveCSS('flex-wrap', 'nowrap');
      await expect(toolbar).toHaveCSS('overflow-x', 'auto');
      const clear = page.getByRole('button', {name: 'Clear formatting', exact: true});
      await clear.scrollIntoViewIfNeeded();
      await expect(clear).toBeInViewport();
    }

    if (item.type !== 'course') {
      const previewOpener = await openProductPreview(page);
      await expect(page.getByRole('dialog', {name: 'Customer preview'})).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', {name: 'Customer preview'})).toBeHidden();
      await expect(previewOpener).toBeFocused();
    }

    const screenshotPath = testInfo.outputPath(
      `${item.type}-${viewport.width}px.png`,
    );
    await page.screenshot({path: screenshotPath, fullPage: true});
    await testInfo.attach(`${item.type} ${viewport.width}px`, {
      path: screenshotPath,
      contentType: 'image/png',
    });
  }
}

test.describe('product creation responsive evidence', () => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires explicitly configured isolated test server and database',
  );

  for (const viewport of productCreationViewports) {
    test(`${viewport.name} — all four editors and supported Preview actions are reachable without page overflow`, async ({page}, testInfo) => {
      await verifyProductCreationAtViewport(page, viewport, testInfo);
    });
  }
});

test('editor sections scroll within the dashboard content without shifting the page', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires isolated test database and authenticated creator',
  );
  await loginAsSeededCreator(page);

  await page.setViewportSize({width: 375, height: 812});
  await page.goto('/dashboard/items/new/ebook');
  const editorContent = page.locator('[data-slot="section-content"]');
  const storefrontHeading = page.getByRole('heading', {
    name: 'Storefront placement',
  });
  await expect(page.getByTestId('ebook-editor')).toBeVisible();

  const documentTop = await page.evaluate(() => window.scrollY);
  const editorTop = await editorContent.evaluate(node => node.scrollTop);
  await storefrontHeading.scrollIntoViewIfNeeded();

  await expect(storefrontHeading).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY), 'outer document must not move')
    .toBe(documentTop);
  expect(await editorContent.evaluate(node => node.scrollTop), 'dashboard content must scroll to the section')
    .toBeGreaterThan(editorTop);
});

type HeaderRect = NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>;

async function verifyMobileHeaderAction(
  target: Locator,
  name: string,
  type: string,
  width: number,
  header: HeaderRect,
  breadcrumb: HeaderRect,
) {
  await expect(target).toBeVisible();
  const rect = await target.boundingBox();
  expect(rect, `${type} ${name} target must render`).not.toBeNull();
  expect(rect!.width, `${type} ${name} width`).toBeGreaterThanOrEqual(44);
  expect(rect!.height, `${type} ${name} height`).toBeGreaterThanOrEqual(44);
  expect(
    Math.abs((rect!.y + rect!.height / 2) - (breadcrumb.y + breadcrumb.height / 2)),
    `${type} ${name} stays aligned with breadcrumb at ${width}px`,
  ).toBeLessThanOrEqual(6);
  expect(rect!.y + rect!.height, `${type} ${name} fits header`)
    .toBeLessThanOrEqual(header.y + header.height + 1);
}

async function verifyMobileEditorHeader(page: Page, type: string, width: number) {
  const names = type === 'course'
    ? ['Preview', 'Create course']
    : ['Product actions', 'Save draft', 'Submit for review'];
  const header = page.locator('[data-slot="section-header"]');
  const breadcrumb = header.locator('[data-slot="breadcrumb"]');
  await page.setViewportSize({width, height: 800});
  await expect(breadcrumb).toBeVisible();
  const headerRect = await header.boundingBox();
  const breadcrumbRect = await breadcrumb.boundingBox();
  expect(headerRect).not.toBeNull();
  expect(breadcrumbRect).not.toBeNull();
  expect(headerRect!.height, `${type} at ${width}px uses a compact header`)
    .toBeLessThanOrEqual(60);

  for (const name of names) {
    await verifyMobileHeaderAction(
      page.getByRole('button', {name, exact: true}),
      name, type, width, headerRect!, breadcrumbRect!,
    );
  }

  const overflow = await page.evaluate(
    () => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
  );
  expect(overflow, `${type} must not horizontally overflow at ${width}px`)
    .toBeLessThanOrEqual(1);
}

test('mobile creator headers keep labeled 44px actions in one row', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires isolated test database and authenticated creator',
  );
  await loginAsSeededCreator(page);
  for (const type of ['digital', 'ebook', 'audio', 'course'] as const) {
    await page.goto(`/dashboard/items/new/${type}`);
    for (const width of [320, 360, 390]) {
      await verifyMobileEditorHeader(page, type, width);
    }
  }
});

test('200% text resize preserves readable editors, Preview and keyboard focus', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires the isolated browser QA environment',
  );
  // Text resizing is distinct from browser-toolbar zoom. The existing
  // 320px/720px viewport matrix covers reflow, while this test checks
  // large root text at a fixed layout width without changing DPR.
  await page.setViewportSize({width: 720, height: 900});
  await loginAsSeededCreator(page);
  for (const item of [
    {type: 'digital', heading: /create digital product/i},
    {type: 'ebook', heading: /create e-book/i},
    {type: 'audio', heading: /create audio/i},
    {type: 'course', heading: /create course/i},
  ] as const) {
    await page.goto(`/dashboard/items/new/${item.type}`);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    const fontSize = await page.evaluate(() =>
      Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
    );
    expect(fontSize, 'Root text must genuinely resize').toBeGreaterThanOrEqual(30);
    await expect(page.getByRole('heading', {name: item.heading, level: 1})).toBeVisible();

    const overflow = await page.evaluate(() =>
      Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
    );
    if (overflow > 1) {
      console.log('TEXT_RESIZE_OVERFLOW', JSON.stringify({type: item.type, overflow}));
    }
    expect(overflow, `${item.type} text resizing must not create horizontal page scroll`).toBeLessThanOrEqual(1);
    const previewOpener = await openProductPreviewWithKeyboard(page);
    await expect(page.getByRole('dialog', {name: 'Customer preview'})).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(previewOpener).toBeFocused();

    const shot = testInfo.outputPath(`text-resize-200pct-${item.type}.png`);
    await page.screenshot({path: shot, fullPage: true});
    await testInfo.attach(`200% root text ${item.type}`, {
      path: shot,
      contentType: 'image/png',
    });
  }
});

test('keyboard-only product choice and Preview support focus return', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires disposable database and synthetic creator',
  );
  await page.setViewportSize({width: 360, height: 800});
  await loginAsSeededCreator(page);
  await page.goto('/dashboard/items/new');

  const radios = page.getByRole('radio');
  await expect(radios).toHaveCount(4);
  await radios.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(radios.nth(1)).toBeChecked();

  const continueButton = page.getByRole('button', {name: 'Continue'});
  await expect(continueButton).toBeEnabled();
  await continueButton.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/dashboard\/items\/new\/ebook$/);

  const previewOpener = await openProductPreviewWithKeyboard(page);
  const dialog = page.getByRole('dialog', {name: 'Customer preview'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', {name: 'Close', exact: true}).first()).toBeVisible();
  await expect.poll(async () => {
    const box = await dialog.boundingBox();
    return box && [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)];
  }).toEqual([0, 0, 360, 800]);
  await expect(dialog.getByRole('heading', {level: 1})).toBeVisible();
  await expect.poll(() => dialog.evaluate(node => {
    const body = node.querySelector('[data-slot="dialog-body"]')!;
    return body.scrollWidth - body.clientWidth;
  })).toBeLessThanOrEqual(1);
  // The customer preview is modal: keyboard focus must remain inside it.
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    // Base UI may restore the trapped focus on the next microtask after Tab.
    // Keep the containment contract: persistent focus outside the dialog fails.
    await expect.poll(
      () => dialog.evaluate(node => node.contains(document.activeElement)),
      {message: `Preview focus escaped the dialog after Tab ${i + 1}`, timeout: 2000},
    ).toBe(true);
  }
  await page.keyboard.press('Shift+Tab');
  await expect.poll(
    () => dialog.evaluate(node => node.contains(document.activeElement)),
    {message: 'Preview focus escaped the dialog after Shift+Tab', timeout: 2000},
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(previewOpener).toBeFocused();
});

test('optional Storefront lookup failure can retry without creating or saving a product', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires disposable test database and synthetic creator',
  );
  await loginAsSeededCreator(page);

  let attempts = 0;
  let unexpectedCreates = 0;
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/items') {
      unexpectedCreates++;
    }
  });
  await page.route('**/api/v1/biolinks?fields_preset=editor-picker', async route => {
    attempts++;
    if (attempts === 1) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({message: 'Isolated synthetic Storefront outage'}),
      });
    } else {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({data: []}),
      });
    }
  });

  await page.goto('/dashboard/items/new/digital?billing=free');
  await selectCreatorStep(page, 'Storefront', 4);
  const placement = page.getByRole('region', {name: 'Storefront placement'});
  await expect(placement.getByText('Optional', {exact: true})).toBeVisible();
  await expect(placement).toHaveAccessibleDescription('Optional');
  await expect(placement.getByText('Unable to load Storefronts. Your product can still be saved or submitted. Retry to choose placement.')).toBeVisible();
  await expect(placement.getByText(/Create a Storefront later if you want to display it there/)).toHaveCount(0);
  await expect(page.getByRole('button', {name: 'Save draft'})).toBeEnabled();

  await placement.getByRole('button', {name: 'Retry Storefront loading'}).click();
  await expect(placement.getByText(/Create a Storefront later if you want to display it there/)).toBeVisible();
  await expect(placement.getByText(/Unable to load Storefronts/)).toHaveCount(0);
  expect(attempts).toBe(2);
  expect(unexpectedCreates).toBe(0);
});

test('invalid upload is announced and removable without submitting a product', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires disposable database and synthetic creator',
  );
  await loginAsSeededCreator(page);
  await page.goto('/dashboard/items/new/digital');
  await selectCreatorStep(page, 'Files & sample', 2);
  const files = page.getByRole('region', {name: 'Files buyers receive'});
  const browse = files.getByRole('button', {name: 'Browse files', exact: true});
  const fileInput = files.locator('input[type="file"]');
  await expect(fileInput).toHaveCount(1);

  // Assert genuine keyboard activation of the upload input, without depending
  // on Chromium showing an OS file chooser in a headless CI environment.
  await fileInput.evaluate(input => {
    input.addEventListener('click', () => {
      input.setAttribute('data-keyboard-activated', 'true');
    }, {once: true});
  });
  await browse.focus();
  await expect(browse).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(fileInput).toHaveAttribute('data-keyboard-activated', 'true');

  // Directly attach a synthetic invalid file for deterministic validation QA.
  // Playwright supports setting files on inputs hidden from the visual layout.
  await fileInput.setInputFiles({
    name: 'unsupported-e2e.exe',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('synthetic invalid file'),
  });
  await expect(files.getByRole('alert')).toContainText('Unsupported file type');
  await files.getByRole('button', {name: 'Remove unsupported-e2e.exe'}).click();
  await expect(files.getByRole('alert')).toHaveCount(0);
});

async function mockSyntheticDraftEdit(
  page: Page,
  productId: number,
  submitResponse: 'validation' | 'network',
) {
  const product = {
    id: productId,
    title: 'Synthetic creator lifecycle guide',
    description: 'Isolated browser evidence',
    price_cents: 1500,
    currency: 'etb',
    status: 'draft',
    type: 'digital',
    cover: null,
    cover_file_entry_id: null,
    files: [{id: 551, name: 'guide.pdf', file_size: 2000, extension: 'pdf'}],
    samples: [],
    biolink_ids: [],
  };
  let updates = 0;
  let submissions = 0;
  const methods: string[] = [];
  // Match the entire item API family, then dispatch by pathname and method.
  // The previous exact-match route covered GET hydration but let a later
  // write escape to Laravel and produce a synthetic-ID 404.
  await page.route('**/api/v1/items**', async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    const method = request.method();
    // Linket's shared apiClient deliberately transports PUT as a POST with
    // X-HTTP-Method-Override: PUT (and _method=PUT in query parameters).
    // Match the logical Laravel operation, not just the wire verb.
    const override = request.headers()['x-http-method-override'] ??
      new URL(request.url()).searchParams.get('_method');
    const effectiveMethod = method === 'POST' && override?.toUpperCase() === 'PUT'
      ? 'PUT'
      : method;
    if (!pathname.startsWith(`/api/v1/items/${productId}`)) {
      await route.continue();
      return;
    }
    methods.push(`${method}${override ? ` [${override}]` : ''} ${pathname}`);
    if (pathname === `/api/v1/items/${productId}` && effectiveMethod === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({data: product}),
      });
      return;
    }
    if (pathname === `/api/v1/items/${productId}` && effectiveMethod === 'PUT') {
      updates++;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({data: product}),
      });
      return;
    }
    if (pathname === `/api/v1/items/${productId}/submit` && method === 'POST') {
      submissions++;
      if (submitResponse === 'network') {
        await route.abort('failed');
      } else {
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'Cannot submit synthetic draft',
            errors: {title: ['Please correct the title before review.']},
          }),
        });
      }
      return;
    }
    // Test failures must not send synthetic item writes to the real test API.
    console.error('UNEXPECTED_SYNTHETIC_ITEM_REQUEST', method, override, pathname);
    await route.abort('failed');
  });
  return {get updates() {return updates;}, get submissions() {return submissions;}, methods};
}

test('manual Save cannot overtake an in-flight isolated draft autosave', async ({page}) => {
  test.skip(process.env.LINKET_ISOLATED_E2E !== '1', 'Requires isolated creator fixture');
  await page.setViewportSize({width: 1280, height: 900});
  await loginAsSeededCreator(page);
  const id = 999994;
  const itemPath = `/api/v1/items/${id}`;
  const draftPath = `${itemPath}/draft`;
  const product = {
    id, title: 'Original draft', description: 'Original copy',
    price_cents: 1500, currency: 'etb', type: 'digital', status: 'draft',
    cover: null, cover_file_entry_id: null,
    files: [{id: 551, name: 'guide.pdf', file_size: 2000, extension: 'pdf'}],
    samples: [], biolink_ids: [],
  };
  let releaseDraft!: () => void;
  const pending = new Promise<void>(resolve => { releaseDraft = resolve; });
  let draftCalls = 0;
  let manualCalls = 0;
  let manualTitle = '';
  await page.route('**/api/v1/items**', async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (pathname !== itemPath && pathname !== draftPath) {
      await route.continue();
      return;
    }
    if (request.method() === 'GET') {
      await route.fulfill({json: {data: product}});
      return;
    }
    if (pathname === draftPath) {
      draftCalls++;
      if (draftCalls === 1) await pending;
    } else {
      manualCalls++;
      const payload = request.postDataJSON() as {title: string};
      manualTitle = payload.title;
    }
    await route.fulfill({json: {data: {...product, title: manualTitle || product.title}}});
  });
  try {
    await page.goto(`/dashboard/items/${id}/edit`);
    const title = page.locator('#product-title');
    const save = page.getByRole('button', {name: 'Save draft'});
    await expect(title).toHaveValue('Original draft');
    await title.fill('Older autosave');
    await expect.poll(() => draftCalls).toBe(1);
    await expect(save).toBeDisabled();
    await title.fill('Latest manual edit');
    await page.keyboard.press('Control+s');
    expect(manualCalls).toBe(0);
    releaseDraft();
    await expect(save).toBeEnabled();
    await save.click();
    await expect.poll(() => manualCalls).toBe(1);
    expect(manualTitle).toBe('Latest manual edit');
  } finally {
    releaseDraft();
  }
});

test('a saved draft reports submission validation failure and focuses the invalid field', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Uses isolated creator and synthetic intercepted API responses',
  );
  await page.setViewportSize({width: 360, height: 800});
  await loginAsSeededCreator(page);
  const id = 999997;
  const draft = await mockSyntheticDraftEdit(page, id, 'validation');
  await page.goto(`/dashboard/items/${id}/edit`);
  await expect(page.getByRole('heading', {name: /Edit digital product/i})).toBeVisible();
  await page.getByRole('button', {name: 'Submit for review'}).click();
  await expect(
    page.getByRole('alert').filter({hasText: 'Draft saved, but submission failed.'}),
    'Intercepted requests: ' + draft.methods.join(', '),
  ).toBeVisible();
  await expect(page.getByText('Please correct the title before review.')).toBeVisible();
  await expect(page.locator('#product-title')).toBeFocused();
  expect(draft.updates).toBe(1);
  expect(draft.submissions).toBe(1);
});

test('unknown submission cannot silently submit a saved draft twice', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Uses isolated creator and synthetic intercepted API responses',
  );
  await loginAsSeededCreator(page);
  const id = 999996;
  const draft = await mockSyntheticDraftEdit(page, id, 'network');
  await page.goto(`/dashboard/items/${id}/edit`);
  await page.getByRole('button', {name: 'Submit for review'}).click();
  await expect(
    page.getByRole('alert').filter({hasText: 'Draft saved, but we could not confirm submission.'}),
    'Intercepted requests: ' + draft.methods.join(', '),
  ).toBeVisible();
  await expect(page.getByRole('button', {name: 'Submit for review'})).toBeDisabled();
  await expect(page.getByRole('link', {name: 'Check My Items'})).toBeVisible();
  await page.getByRole('button', {name: 'Submit for review'}).evaluate(button => {
    button.dispatchEvent(new MouseEvent('click', {bubbles: true}));
  });
  expect(draft.updates).toBe(1);
  expect(draft.submissions).toBe(1);
});

test('Course creation with an unknown network result never issues a second POST', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires disposable test database and synthetic creator',
  );
  await page.setViewportSize({width: 360, height: 800});
  await loginAsSeededCreator(page);
  let attempts = 0;
  await page.route('**/api/v1/items', async route => {
    if (route.request().method() === 'POST') {
      attempts++;
      await route.abort('failed');
    } else {
      await route.continue();
    }
  });

  await page.goto('/dashboard/items/new/course?billing=free');
  await page.getByRole('textbox', {name: 'Course title'}).fill('Synthetic QA course');
  await page.getByRole('button', {name: 'Create course'}).click();
  await expect(page.getByRole('alert')).toContainText('We could not confirm whether the course was created.');
  await expect(page.getByRole('button', {name: 'Create course'})).toBeDisabled();
  await expect(page.getByRole('link', {name: 'Check My Items'})).toBeVisible();
  await page.locator('#course-create-form').evaluate(element => {
    (element as HTMLFormElement).requestSubmit();
  });
  expect(attempts).toBe(1);
  // The escape hatch must be reachable without a pointer, even after an
  // uncertain POST that blocks another create attempt.
  const recoveryLink = page.getByRole('link', {name: 'Check My Items'});
  await recoveryLink.focus();
  await expect(recoveryLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/dashboard\/items$/);
  expect(attempts).toBe(1);
});

test('short mobile RTL, dark mode and long titles preserve all four editor layouts', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires isolated test database and authenticated creator',
  );
  await page.emulateMedia({reducedMotion: 'reduce'});
  await loginAsSeededCreator(page);
  await page.context().addCookies([{
    name: 'be-color-scheme', value: 'dark', url: new URL(page.url()).origin,
  }]);
  let createRequests = 0;
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/items') {
      createRequests++;
    }
  });
  const viewports = [
    {width: 375, height: 667},
    {width: 430, height: 932},
  ] as const;
  const types = [
    {type: 'digital', title: /create digital product/i, input: '#product-title'},
    {type: 'ebook', title: /create e-book/i, input: '#product-title'},
    {type: 'audio', title: /create audio/i, input: '#product-title'},
    {type: 'course', title: /create course/i, input: '#course-title'},
  ] as const;
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const item of types) {
      await page.goto(`/dashboard/items/new/${item.type}`);
      await expect(page.getByRole('heading', {name: item.title, level: 1})).toBeVisible();
      await expect(page.locator('html')).toHaveClass(/\bdark\b/);
      await page.evaluate(() => {
        document.documentElement.dir = 'rtl';
      });
      await page.locator(item.input).fill(
        'A long creator product title that must not displace the form actions or make the page scroll horizontally in reduced-motion RTL mode',
      );
      const layout = await page.evaluate(() => ({
        overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
        rtl: document.documentElement.dir === 'rtl',
        dark: document.documentElement.classList.contains('dark'),
      }));
      expect(layout.rtl && layout.dark).toBe(true);
      expect(layout.overflow, `${item.type} at ${viewport.width}px in RTL/dark`).toBeLessThanOrEqual(1);
      const previewOpener = await openProductPreviewWithKeyboard(page);
      const dialog = page.getByRole('dialog', {name: 'Customer preview'});
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('button').filter({hasText: 'Buy now'})).toBeDisabled();
      await page.keyboard.press('Escape');
      await expect(previewOpener).toBeFocused();
      // Preserve screenshot evidence for every specialist editor, not only Digital/Course.
      const shot = testInfo.outputPath(`rtl-dark-${item.type}-${viewport.width}.png`);
      await page.screenshot({path: shot, fullPage: true});
      await testInfo.attach(`RTL dark ${item.type} ${viewport.width}px`, {
        path: shot,
        contentType: 'image/png',
      });
    }
  }
  expect(createRequests).toBe(0);
});

test('approval lifecycle and customer Preview never expose private file details', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'All synthetic product responses are intercepted and read-only',
  );
  await loginAsSeededCreator(page);
  const id = 999995;
  let state: 'approved' | 'pending_approval' | 'rejected' = 'approved';
  let pendingUpdate = true;
  let attemptedMutations = 0;
  const secret = 'creator-private-secret-qa.pdf';
  await page.route('**/api/v1/items/**', async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (pathname !== `/api/v1/items/${id}`) {
      await route.continue();
      return;
    }
    if (request.method() !== 'GET') {
      attemptedMutations++;
      await route.abort('failed');
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          id,
          title: 'Synthetic reviewed creator product',
          description: 'Read-only preview audit',
          price_cents: 2000,
          currency: 'etb',
          status: state,
          has_pending_update: pendingUpdate,
          type: 'digital',
          cover: null,
          cover_file_entry_id: null,
          files: [{id: 777, name: secret, file_size: 2000, extension: 'pdf', url: 'https://private.example.test/creator-secret'}],
          samples: [],
          biolink_ids: [],
        },
      }),
    });
  });

  await page.goto(`/dashboard/items/${id}/edit`);
  await expect(page.getByRole('heading', {name: /edit digital product/i, level: 1})).toBeVisible();
  await expect(page.locator('[aria-label="Approved · update under review"]')).toBeVisible();
  await expect(page.getByText('This product remains approved while an update is under review.')).toBeVisible();
  await page.getByRole('button', {name: 'Preview', exact: true}).click();
  const dialog = page.getByRole('dialog', {name: 'Customer preview'});
  await expect(dialog).toBeVisible();
  expect(await dialog.innerHTML()).not.toContain(secret);
  expect(await dialog.innerHTML()).not.toContain('private.example.test');
  await expect(dialog.locator('button').filter({hasText: 'Buy now'})).toBeDisabled();
  await page.keyboard.press('Escape');

  for (const row of [
    {status: 'pending_approval', label: 'In review'},
    {status: 'rejected', label: 'Needs changes'},
    {status: 'approved', label: 'Approved'},
  ] as const) {
    state = row.status;
    pendingUpdate = false;
    await page.reload();
    await expect(page.getByRole('heading', {name: /edit digital product/i, level: 1})).toBeVisible();
    await expect(page.locator(`[aria-label="${row.label}"]`)).toBeVisible();
  }
  expect(attemptedMutations).toBe(0);
});

async function observeCourseBuilderStartup(page: Page, courseId: string) {
  let builderRequests = 0;
  let legacyRequests = 0;
  const builderPath = `/api/v1/items/${courseId}/course-builder`;
  page.on('request', request => {
    if (request.method() !== 'GET') return;
    const path = new URL(request.url()).pathname;
    if (path === builderPath) builderRequests++;
    if (path === `/api/v1/items/${courseId}` || /^\/api\/v1\/courses\/\d+$/.test(path)) legacyRequests++;
  });
  let interceptedBuildRequests = 0;
  await page.route(url => url.pathname === builderPath, async route => {
    if (++interceptedBuildRequests === 1) {
      await route.fulfill({status: 503, json: {message: 'Temporary synthetic failure'}});
    } else {
      await route.continue();
    }
  });
  return {
    assertRecoveredExactlyOnce() {
      expect(builderRequests).toBe(2);
      expect(legacyRequests).toBe(0);
    },
  };
}

test('mobile curriculum returns to unsaved lesson without a false discard prompt', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires an isolated test database with a seeded course containing a lesson',
  );

  await page.setViewportSize({width: 360, height: 800});
  await loginAsSeededCreator(page);

  const courseId = process.env.LINKET_E2E_COURSE_ID;
  if (!courseId || !/^[1-9]\d*$/.test(courseId)) {
    throw new Error('Missing numeric LINKET_E2E_COURSE_ID for isolated browser QA');
  }
  const observation = await observeCourseBuilderStartup(page, courseId);
  await page.goto(`/dashboard/items/${courseId}/course?notice=moved-to-builder`);
  await expect(page.getByRole('alert').filter({hasText: 'Could not open course'})).toBeVisible();
  const retry = page.getByRole('button', {name: 'Retry loading course'});
  await expect(retry).toBeVisible();
  await retry.click();
  await expect(page.getByRole('heading', {name: 'Curriculum'})).toBeFocused();
  observation.assertRecoveredExactlyOnce();
  const resume = page.getByRole('button', {name: 'Continue editing'});
  await expect(resume).toBeVisible();
  await resume.click();

  const title = page.getByRole('textbox', {name: 'Lesson title'});
  await expect(title).toBeVisible();
  const original = await title.inputValue();
  const draft = `${original} (unsaved mobile QA)`;
  await title.fill(draft);

  await page.getByRole('button', {name: 'Back to curriculum'}).click();
  await expect(page.getByRole('heading', {name: 'Curriculum'})).toBeVisible();
  // Dismissing the migrated settings hint only updates the URL. It must
  // not trigger a reload or unmount a lesson with unsaved form edits.
  await page.getByRole('button', {name: 'Dismiss', exact: true}).click();
  await expect(page).not.toHaveURL(/notice=/);
  await expect(resume).toBeVisible();
  await resume.click();

  await expect(page.getByRole('textbox', {name: 'Lesson title'})).toHaveValue(draft);
  observation.assertRecoveredExactlyOnce();
  await expect(page.getByRole('alertdialog', {name: 'Discard unsaved changes?'})).toHaveCount(0);

  const screenshotPath = testInfo.outputPath('mobile-lesson-resumed-unsaved.png');
  await page.screenshot({path: screenshotPath, fullPage: true});
  await testInfo.attach('Course same-lesson resume 360px', {
    path: screenshotPath,
    contentType: 'image/png',
  });
  // No save, publish, reorder, upload, or API mutation is triggered.
});

test('rejects empty product drafts and course forms without creating an item', async ({
  page,
}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires an isolated test server and seeded creator',
  );
  await page.setViewportSize({width: 375, height: 812});
  await loginAsSeededCreator(page);

  let unexpectedCreates = 0;
  page.on('request', request => {
    if (
      request.method() === 'POST' &&
      new URL(request.url()).pathname === '/api/v1/items'
    ) {
      unexpectedCreates++;
    }
  });

  for (const type of ['digital', 'ebook', 'audio', 'course'] as const) {
    await page.goto(`/dashboard/items/new/${type}`);
    const submit = page.getByRole('button', {
      name: type === 'course' ? 'Create course' : 'Save draft',
    });
    await submit.click();

    await expect(page).toHaveURL(new RegExp(`/dashboard/items/new/${type}$`));
    if (type === 'course') {
      await expect(page.locator('#course-title')).toBeFocused();
      await expect(page.getByText('Add a course title.')).toBeVisible();
    } else {
      await expect(
        page.getByText('Choose Free access or Paid before saving.'),
      ).toBeVisible();
    }
    expect(unexpectedCreates, `Empty ${type} must not POST a product`).toBe(0);
  }
});


test('compact product picker modal exposes all choices and actions on mobile and desktop', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1',
    'Requires isolated test database and synthetic creator',
  );
  await loginAsSeededCreator(page);
  for (const viewport of [{width: 360, height: 640}, {width: 390, height: 844}, {width: 1440, height: 900}]) {
    await page.setViewportSize(viewport);
    await page.goto('/dashboard/items');
    await page.getByRole('button', {name: 'New product', exact: true}).click();
    const dialog = page.getByRole('dialog', {name: 'What are you selling?'});
    const radios = dialog.getByRole('radio');
    const next = dialog.getByRole('button', {name: 'Continue'});
    await expect(radios).toHaveCount(4);
    await expect(next).toBeDisabled();
    const cards = dialog.getByRole('radiogroup', {name: 'Product type'}).locator('label');
    await expect(cards).toHaveCount(4);
    await expect.poll(async () => cards.evaluateAll(nodes => {
      const heights = nodes.map(node => node.getBoundingClientRect().height);
      return Math.max(...heights) - Math.min(...heights);
    })).toBeLessThanOrEqual(1);
    await expect(cards.locator('[data-slot="product-type-description"]')).toHaveCount(4);
    await expect(cards.locator('[data-slot="product-type-detail"]')).toHaveCount(4);
    const body = dialog.locator('[data-slot="dialog-body"]');
    await expect.poll(() => body.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
    for (const radio of await radios.all()) {
      await expect(radio).toBeInViewport({ratio: 1});
    }
    await expect(next).toBeInViewport({ratio: 1});
    await expect(dialog.getByRole('button', {name: 'Cancel'})).toBeInViewport({ratio: 1});
    await radios.nth(3).click();
    await expect(radios.nth(3)).toBeChecked();
    await expect(next).toBeEnabled();
    await dialog.getByRole('button', {name: 'Cancel'}).click();
    await expect(dialog).toBeHidden();
  }
});


async function assertPrivateCoursePreviewAtViewport(
  page: Page,
  courseId: string,
  viewport: {width: number; height: number},
  testInfo: TestInfo,
) {
  await page.setViewportSize(viewport);
  const response = await page.goto(`/dashboard/items/${courseId}/course/preview`);
  expect(response?.headers()['x-robots-tag']).toContain('noindex');
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  await expect(page.locator('[data-slot="section-header"]')).toHaveCount(0);
  await expect(page.getByRole('link', {name: 'Back to builder'})).toBeVisible();
  await expect(page.getByRole('button', {name: /Buy now|Get for free/})).toBeDisabled();
  await page.getByRole('tab', {name: 'Curriculum'}).click();
  await expect(page.getByRole('heading', {name: 'Course curriculum'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  const path = testInfo.outputPath(`private-course-preview-${viewport.width}.png`);
  await page.screenshot({path, fullPage: true});
  await testInfo.attach(`Private course preview ${viewport.width}px`, {path, contentType: 'image/png'});
}

function trackPreviewSideEffects(page: Page) {
  const sideEffects: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/v1/public/')) {
      sideEffects.push(path);
      return;
    }
    if (request.method() === 'GET') return;
    if (/checkout|inquiries|download/.test(path)) sideEffects.push(path);
  });
  return sideEffects;
}

test('saved course opens a standalone private storefront preview, never public checkout or curriculum', async ({page}, testInfo) => {
  test.skip(process.env.LINKET_ISOLATED_E2E !== '1', 'Requires an isolated seeded creator course');
  const courseId = process.env.LINKET_E2E_COURSE_ID;
  if (!courseId || !/^[1-9]\d*$/.test(courseId)) throw new Error('Missing isolated course fixture');
  await loginAsSeededCreator(page);
  const sideEffects = trackPreviewSideEffects(page);
  for (const viewport of [{width: 320, height: 700}, {width: 1440, height: 900}]) {
    await assertPrivateCoursePreviewAtViewport(page, courseId, viewport, testInfo);
  }
  expect(sideEffects).toEqual([]);
});


// This independent UI fixture exercises the gated editor, without changing
// server feature flags, purchasing anything, or contacting Telegram. The
// actual provider lifecycle is a separate QA acceptance gate.
test.describe('Telegram access editor (synthetic provider UI)', () => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1' ||
      process.env.E2E_BASE_URL !== 'http://127.0.0.1:8081',
    'Requires loopback-only disposable browser QA',
  );

  for (const width of [320, 390, 1440]) {
    test(`creator can configure and privately preview access at ${width}px`, async ({page}, testInfo) => {
      await page.setViewportSize({width, height: 900});
      await loginAsSeededCreator(page);
      await page.addInitScript(() => {
        if (!location.pathname.startsWith('/dashboard/items/new')) return;
        let bootstrap: unknown;
        Object.defineProperty(window, 'bootstrapData', {
          configurable: true,
          get: () => bootstrap,
          set: (value: unknown) => {
            const source = typeof value === 'string' ? JSON.parse(value) : value;
            bootstrap = {...source, telegram_access_enabled: true, telegram_access_bot_username: 'SyntheticAccessBot'};
          },
        });
      });

      let writes = 0;
      await page.route('**/api/v1/telegram-access/**', async route => {
        const request = route.request();
        if (request.method() !== 'GET') {
          writes++;
          await route.abort();
          return;
        }
        const path = new URL(request.url()).pathname;
        const data = path.endsWith('/identity') ? {connected: true} : path.endsWith('/chats') ? {
          chats: [{id: 19, chat_type: 'supergroup', verified_at: '2027-01-01T20:00:00Z', disconnected_at: null}],
        } : null;
        if (data === null) await route.abort();
        else await route.fulfill({json: data});
      });
      await page.route('**/api/v1/items**', async route => {
        if (route.request().method() === 'GET') await route.continue();
        else { writes++; await route.abort(); }
      });
      await page.goto('/dashboard/items/new');
      await expect(page.getByRole('radio', {name: /Telegram access/i})).toBeVisible();
      await page.getByRole('radio', {name: /Telegram access/i}).click();
      await page.getByRole('button', {name: 'Continue'}).click();
      await expect(page).toHaveURL(/\/dashboard\/items\/new\/telegram_access$/);
      await expect(page.getByRole('heading', {name: 'Create Telegram access', level: 1})).toBeVisible();
      const save = page.getByRole('button', {name: 'Save draft'});
      const submit = page.getByRole('button', {name: 'Submit for review'});
      await expect(save).toBeDisabled();
      await expect(submit).toBeDisabled();

      await page.getByLabel(/Product title/).fill('Example private design community');
      await page.getByLabel(/One-time price/).fill('300');
      const chat = page.getByRole('combobox', {name: 'Private group or channel'});
      await expect(chat.getByRole('option', {name: 'Group #19'})).toHaveCount(1);
      await chat.selectOption('19');
      await page.getByRole('combobox', {name: /Access duration/}).selectOption('90');
      await expect(save).toBeEnabled();
      await expect(submit).toBeEnabled();

      const preview = page.getByRole('button', {name: 'Preview', exact: true});
      if (width < 640) {
        for (const action of [preview, save, submit]) {
          const rect = await action.boundingBox();
          expect(rect).not.toBeNull();
          expect(rect!.height).toBeGreaterThanOrEqual(44);
          expect(rect!.width).toBeGreaterThanOrEqual(44);
          expect(rect!.x + rect!.width).toBeLessThanOrEqual(width + 1);
        }
      }
      await verifyNoProductOverflow(page, 'telegram_access', width, testInfo);
      await preview.press('Enter');
      const dialog = page.getByRole('dialog', {name: 'Customer preview'});
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('90 days of private Telegram access')).toBeVisible();
      await expect(dialog.getByRole('button', {name: 'Buy now'})).toBeDisabled();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(preview).toBeFocused();
      expect(writes).toBe(0);
    });
  }
});
