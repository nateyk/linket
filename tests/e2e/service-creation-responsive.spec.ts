import {expect, test, type Locator, type Page, type TestInfo} from '@playwright/test';
import process from 'node:process';

/**
 * Authenticated Service Creation QA against the isolated Laravel test server.
 * Never point this suite at production; it intentionally exercises creator
 * writes only when the disposable test database guard is present.
 */
const isIsolated = process.env.LINKET_ISOLATED_E2E === '1'
  && process.env.APP_ENV === 'testing'
  && process.env.DB_DATABASE === 'belink_test'
  && process.env.E2E_BASE_URL === 'http://127.0.0.1:8081';

const serviceCreationViewports = [
  {name: '320px reflow', width: 320, height: 900},
  {name: '360px mobile', width: 360, height: 800},
  {name: '375px mobile', width: 375, height: 812},
  {name: '430px large phone', width: 430, height: 932},
  {name: '768px tablet', width: 768, height: 1024},
  {name: '1024px small desktop', width: 1024, height: 768},
  {name: '1440px desktop', width: 1440, height: 900},
] as const;

async function signIn(page: Page) {
  await page.goto('/login');
  await expect(page.getByRole('heading', {name: 'Login to your account'})).toBeVisible();
  await page.getByRole('textbox', {name: 'Email Address'}).fill(
    process.env.LINKET_E2E_CREATOR_EMAIL ?? 'e2e-buyer-creator@example.test',
  );
  await page.getByRole('textbox', {name: 'Password'}).fill(
    process.env.LINKET_E2E_CREATOR_PASSWORD ?? 'E2eBuyerCreator!23',
  );
  await page.getByRole('button', {name: 'Login', exact: true}).click();
  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, {timeout: 15000});
}

function serviceTabs(page: Page): Locator {
  return page.locator('[data-slot="tabs-list"]');
}

async function selectServiceTab(page: Page, label: 'Details & media' | 'Packages & settings') {
  const tab = page.getByRole('tab', {name: label, exact: true});
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

async function verifyResponsiveServiceSetup(
  page: Page,
  tabs: Locator,
  width: number,
  testInfo: TestInfo,
) {
  const layout = await tabs.evaluate(tabList => {
    const content = tabList.closest('[data-slot="section-content"]')!;
    const activeTab = tabList.querySelector<HTMLElement>('[aria-selected="true"]')!;
    const panel = document.getElementById(activeTab.getAttribute('aria-controls')!)!;
    const editor = panel.querySelector<HTMLElement>('#service-step-basics')!;
    const list = tabList.getBoundingClientRect();
    const form = editor.getBoundingClientRect();
    const contentScroller = tabList.parentElement?.nextElementSibling as HTMLElement;
    return {
      contentLeft: content.getBoundingClientRect().left,
      tabListLeft: list.left,
      tabListRight: list.right,
      tabListBottom: list.bottom,
      formTop: form.top,
      contentScrollTop: contentScroller.scrollTop,
      formWidth: form.width,
      columns: getComputedStyle(panel.querySelector<HTMLElement>('.grid')!).gridTemplateColumns.split(' ').length,
      panelVisible: panel.getBoundingClientRect().width > 0,
    };
  });

  expect(layout.panelVisible, 'The selected editor panel is visible').toBe(true);
  expect(layout.tabListLeft).toBeGreaterThanOrEqual(layout.contentLeft);
  expect(layout.tabListRight).toBeLessThanOrEqual(width + 1);
  if (width >= 1024) {
    expect(layout.columns, 'Wide service editor uses a two-column layout').toBe(2);
  } else {
    expect(layout.columns, 'Narrow service editor uses one column').toBe(1);
    expect(layout.formTop + layout.contentScrollTop).toBeGreaterThan(layout.tabListBottom);
  }
  if (width >= 1280) {
    expect(layout.formWidth, 'The service form remains wide enough for package comparison')
      .toBeGreaterThan(480);
  }

  const setupScreenshot = testInfo.outputPath(`service-setup-${width}px.png`);
  await page.screenshot({path: setupScreenshot, fullPage: true});
  await testInfo.attach(`Service setup ${width}px`, {
    path: setupScreenshot,
    contentType: 'image/png',
  });
}

async function verifyServiceCover(page: Page) {
  const cover = page.getByRole('button', {name: 'Cover image', exact: true});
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

/**
 * Check the visible compact header independently of the long service
 * creation journey. Keep viewport-specific layout branches outside the
 * test.describe body so the workflow itself stays easy to follow.
 */
async function verifyServiceBreadcrumb(page: Page) {
  // The H1 is screen-reader-only. Check the actual visible breadcrumb.
  const breadcrumb = page.locator('[data-slot="section-header"] [data-slot="breadcrumb"]');
  const currentPage = breadcrumb.locator('[data-slot="breadcrumb-page"]');
  await expect(breadcrumb).toBeVisible();
  await expect(currentPage).toHaveText('Create a service');

  // Check the same clipping constraints at every viewport size. This keeps
  // mobile coverage without adding conditional branches to the QA journey.
  const clippedByNav = await currentPage.evaluate(node => {
    const nav = node.closest('[data-slot="breadcrumb"]')!;
    return Math.max(
      0,
      node.getBoundingClientRect().right - nav.getBoundingClientRect().right,
    );
  });
  // Long names can show an ellipsis, but may not spill into the action group.
  expect(clippedByNav, 'Service breadcrumb must fit inside its header')
    .toBeLessThanOrEqual(1);
}

test.describe('Service Creation — authenticated browser acceptance', () => {
  test.skip(!isIsolated, 'Requires disposable belink_test and loopback server');
  test.setTimeout(90_000);

  for (const viewport of serviceCreationViewports) {
    test(`${viewport.name}: readable editor and keyboard-safe customer preview`, async ({page}, testInfo) => {
      const tabs = await openServiceCreationAtViewport(page, viewport, testInfo);

      // Switching tabs is local-only and retains unsaved details.
      await page.locator('#title').fill('E2E preview draft');
      await selectServiceTab(page, 'Packages & settings');
      await expect(page.getByRole('heading', {name: 'Packages'})).toBeVisible();
      await expect(page.getByRole('heading', {name: 'FAQ'})).toBeVisible();

      await verifyPackageInteractions(page);
      await verifyOptionalServiceEditors(page, viewport.width, testInfo);

      const packageScreenshot = testInfo.outputPath('service-packages-' + viewport.width + 'px.png');
      await page.screenshot({path: packageScreenshot, fullPage: true});
      await testInfo.attach('Service packages ' + viewport.width + 'px', {
        path: packageScreenshot,
        contentType: 'image/png',
      });

      await selectServiceTab(page, 'Details & media');
      await expect(page.locator('#title')).toHaveValue('E2E preview draft');
      await selectServiceTab(page, 'Packages & settings');
      await expect(page.getByRole('region', {name: 'Basic package details'})
        .getByRole('textbox', {name: 'Delivery days'})).toHaveValue('5');
      await expect(page.getByRole('checkbox', {name: 'Include Vector source files in Standard'}))
        .toHaveAttribute('aria-checked', 'true');
      await selectServiceTab(page, 'Details & media');
      await expect(tabs).toBeInViewport({ratio: 0.5});
      await expect(page.getByRole('heading', {name: 'Basics'})).toBeInViewport();

      await verifyServicePreview(page, viewport.width, testInfo);
    });
  }

  test('a temporary storefront API failure shows Retry without making a service', async ({page}) => {
    await verifyStorefrontRetry(page);
  });

  test('isolated creator publishes an optional-package service then edits and deletes it', async ({page}) => {
    await verifyServiceLifecycle(page);
  });
});

async function openServiceCreationAtViewport(
  page: Page,
  viewport: (typeof serviceCreationViewports)[number],
  testInfo: TestInfo,
): Promise<Locator> {
  await page.setViewportSize({width: viewport.width, height: viewport.height});
  await signIn(page);
  await page.goto('/dashboard/services/new');

  const heading = page.getByRole('heading', {name: 'Create a service', level: 1});
  await expect(heading).toBeVisible();
  const tabs = serviceTabs(page);
  await expect(tabs).toBeVisible();
  const detailTab = page.getByRole('tab', {name: 'Details & media', exact: true});
  const packagesTab = page.getByRole('tab', {name: 'Packages & settings', exact: true});
  await expect(detailTab).toHaveAttribute('aria-selected', 'true');
  await expect(packagesTab).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Basics'})).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Media and links'})).toBeVisible();

  await verifyResponsiveServiceSetup(page, tabs, viewport.width, testInfo);
  await verifyServiceCover(page);

  await verifyServiceBreadcrumb(page);
  return tabs;
}

async function verifyServicePreview(page: Page, width: number, testInfo: TestInfo) {
  const horizontalOverflow = await page.evaluate(() =>
    Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
  );
  expect(horizontalOverflow, `No page overflow at ${width}px`).toBeLessThanOrEqual(1);

  const preview = page.getByRole('button', {name: 'Preview', exact: true});
  await expect(preview).toBeVisible();
  await preview.click();
  const dialog = page.getByRole('dialog', {name: 'Customer preview'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('E2E preview draft')).toBeVisible();
  await expect(dialog.getByText('Message our studio')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(preview).toBeFocused();

  const screenshot = testInfo.outputPath(`service-create-${width}px.png`);
  await page.screenshot({path: screenshot, fullPage: true});
  await testInfo.attach(`Service create ${width}px`, {
    path: screenshot,
    contentType: 'image/png',
  });
}

async function verifyStorefrontRetry(page: Page) {
  await signIn(page);
  let outageActive = true;
  let finishSlowLookup!: () => void;
  const slowLookup = new Promise<void>(resolve => { finishSlowLookup = resolve; });
  let interceptedStoreRequests = 0;
  let attemptedCreates = 0;

  page.on('request', request => {
    if (request.method() === 'POST'
      && new URL(request.url()).pathname === '/api/v1/services') {
      attemptedCreates++;
    }
  });

  // Keep the simulated outage active until the creator clicks Retry.
  // Failing only the first request is race-prone if the page retries or
  // remounts while initialization is still settling.
  await page.route(
    url => url.pathname === '/api/v1/stores'
      && url.searchParams.get('fields_preset') === 'editor-picker',
    async route => {
      interceptedStoreRequests++;
      if (outageActive) {
        await slowLookup;
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({message: 'Synthetic storefront outage'}),
        });
      } else {
        await route.continue();
      }
    },
  );

  await page.goto('/dashboard/services/new', {waitUntil: 'commit'});
  // Leave storefront selection unresolved while the real form accepts typing.
  try {
    const title = page.getByRole('textbox', {name: 'Title', exact: true});
    await expect(title).toBeEditable();
    await title.fill('Synthetic typing during slow startup');
    await expect(page.getByRole('button', {name: 'Publish service'})).toBeDisabled();
    await expect(page.getByRole('button', {name: 'Save draft'})).toBeDisabled();
    expect(attemptedCreates).toBe(0);
  } finally {
    finishSlowLookup();
  }
  await expect(page.getByText('Unable to load service')).toBeVisible();
  await expect(page.getByRole('textbox', {name: 'Title', exact: true})).toHaveValue('Synthetic typing during slow startup');
  await expect(page.getByRole('button', {name: 'Try again'})).toBeVisible();
  expect(interceptedStoreRequests).toBeGreaterThan(0);
  await expect(page.getByText('Create a storefront first')).toHaveCount(0);

  outageActive = false;
  await page.getByRole('button', {name: 'Try again'}).click();
  await expect(page.getByRole('heading', {name: 'Create a service', level: 1})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Preview', exact: true})).toBeEnabled();
  await expect(page.getByRole('button', {name: 'Publish service'})).toBeEnabled();
  await expect(page.getByRole('textbox', {name: 'Title', exact: true})).toHaveValue('Synthetic typing during slow startup');
  expect(interceptedStoreRequests).toBeGreaterThan(1);
  expect(attemptedCreates).toBe(0);
}

async function verifyServiceLifecycle(page: Page) {
  await signIn(page);
  await page.goto('/dashboard/services/new');
  await expect(page.getByRole('heading', {name: 'Create a service', level: 1})).toBeVisible();
  const name = `E2E Service Creation ${Date.now()}`;
  await page.locator('#title').fill(name);
  await page.locator('#short_description').fill('A service supplied directly by the creator.');

  // Preview must read unsaved form state without making an API write.
  await page.getByRole('button', {name: 'Preview', exact: true}).click();
  await expect(page.getByRole('dialog', {name: 'Customer preview'}).getByText(name)).toBeVisible();
  await page.keyboard.press('Escape');

  const createdPromise = page.waitForResponse(response =>
    new URL(response.url()).pathname === '/api/v1/services'
    && response.request().method() === 'POST',
  );
  await page.getByRole('button', {name: 'Publish service'}).click();
  const created = await createdPromise;
  expect(created.status(), 'Service create endpoint with no packages/cover').toBe(201);

  const result = await created.json() as {data: {id: number; status: string; title: string}};
  expect(result.data.id).toBeGreaterThan(0);
  expect(result.data.status).toBe('published');
  expect(result.data.title).toBe(name);
  await expect(page).toHaveURL(/\/dashboard\/services(?:\?.*)?$/);

  const id = result.data.id;
  await page.goto(`/dashboard/services/${id}/edit`);
  await expect(page.getByRole('heading', {name: 'Edit service', level: 1})).toBeVisible();
  await expect(page.locator('#title')).toHaveValue(name);
  await page.getByRole('button', {name: 'Preview', exact: true}).click();
  await expect(page.getByRole('dialog', {name: 'Customer preview'}).getByText(name)).toBeVisible();
  await page.keyboard.press('Escape');

  // Exercise the owner-scoped delete UI; all writes are on disposable belink_test.
  await page.getByRole('button', {name: 'Delete', exact: true}).click();
  const deletion = page.waitForResponse(response => {
    const url = new URL(response.url());
    const method = response.request().method();
    // Linket's shared HTTP client uses Laravel method override for DELETE:
    // POST /api/v1/services/:id?_method=DELETE (204), not native DELETE.
    return url.pathname === `/api/v1/services/${id}`
      && (method === 'DELETE'
        || (method === 'POST' && url.searchParams.get('_method')?.toUpperCase() === 'DELETE'));
  });
  await page.getByRole('button', {name: 'Delete service'}).click();
  expect((await deletion).status()).toBe(204);
  await expect(page).toHaveURL(/\/dashboard\/services(?:\?.*)?$/);
}

test('category outage is nonblocking and unsaved navigation retains entered content', async ({page}) => {
  test.skip(!isIsolated, 'Requires disposable belink_test and loopback server');
  test.setTimeout(90_000);
  await page.setViewportSize({width: 1280, height: 900});
  await signIn(page);
  let outage = true;
  await page.route(
    url => url.pathname === '/api/v1/public/service-categories',
    async route => {
      if (outage) {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({message: 'Isolated category outage'}),
        });
      } else {
        await route.continue();
      }
    },
  );
  await page.goto('/dashboard/services/new');
  const title = page.getByRole('textbox', {name: 'Title', exact: true});
  const editor = page.getByRole('textbox', {name: 'Description', exact: true});
  await expect(title).toBeVisible();
  await expect(editor).toHaveAttribute('contenteditable', 'true');
  await title.fill('Unsaved isolated service');
  await expect(page.getByText('Categories could not load. Other fields are still available.')).toBeVisible();
  outage = false;
  await page.getByRole('button', {name: 'Retry categories'}).click();
  await expect(page.getByText('Categories could not load. Other fields are still available.')).toHaveCount(0);
  await expect(title).toHaveValue('Unsaved isolated service');
  await page.locator('[data-slot="breadcrumb"]').getByRole('link', {name: 'My Services'}).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', {name: 'Stay here'}).click();
  await expect(title).toHaveValue('Unsaved isolated service');
  await page.locator('[data-slot="breadcrumb"]').getByRole('link', {name: 'My Services'}).click();
  await page.getByRole('button', {name: 'Discard changes'}).click();
  await expect(page).toHaveURL(/\/dashboard\/services$/);
});

async function verifyPackageInteractions(page: Page) {
  // The outer Packages panel owns the visual surface. Inner tier choices,
  // details and features must not become their own cards again.
  await expect(
    page.locator('#service-step-packages section.bg-card, #service-step-packages section.rounded-card-sm'),
  ).toHaveCount(0);

  // Three fixed tiers, never an unbounded Add Package form. The matrix
  // must be operable with touch and keyboard at every mobile breakpoint.
  for (const tier of ['Basic', 'Standard', 'Premium']) {
    await expect(page.getByRole('region', {name: tier + ' package', exact: true})).toBeVisible();
  }
  await expect(page.getByRole('button', {name: 'Add package'})).toHaveCount(0);
  await expect(page.getByRole('textbox', {name: 'Package name'})).toHaveCount(0);

  const basic = page.getByRole('switch', {name: 'Enable Basic package'});
  await basic.click();
  await expect(basic).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('region', {name: 'Basic package details'})
    .getByRole('textbox', {name: 'Delivery days'}).fill('5');

  await page.getByRole('textbox', {name: 'Add an included feature'}).fill('Vector source files');
  await page.getByRole('button', {name: 'Add feature'}).click();
  const basicFeature = page.getByRole('checkbox', {name: 'Include Vector source files in Basic'});
  await expect(basicFeature).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('switch', {name: 'Enable Standard package'}).click();
  await expect(page.getByRole('region', {name: 'Standard package details'})).toBeVisible();
  await expect(page.getByRole('textbox', {name: 'Price'})).toHaveCount(1);
  await page.getByRole('button', {name: 'Edit Basic package'}).click();
  await expect(page.getByRole('region', {name: 'Basic package details'})).toBeVisible();
  await page.getByRole('checkbox', {name: 'Include Vector source files in Standard'}).click();
  await expect(page.getByRole('checkbox', {name: 'Include Vector source files in Standard'}))
    .toHaveAttribute('aria-checked', 'true');
}

async function verifyOptionalServiceEditors(page: Page, width: number, testInfo: TestInfo) {
  // Test the real optional editors at every viewport, including keyboard focus.
  await page.getByRole('button', {name: 'FAQ', exact: true}).click();
  await page.getByRole('button', {name: 'Add FAQ'}).click();
  const faq = page.locator('#service-step-faq');
  await expect(faq.getByRole('textbox', {name: 'Question', exact: true})).toBeFocused();
  await faq.getByRole('textbox', {name: 'Question', exact: true}).fill('How long does delivery take?');
  await faq.getByRole('textbox', {name: 'Answer'}).fill('Five working days.');
  await page.getByRole('button', {name: 'Questions for buyers'}).click();
  await page.getByRole('button', {name: 'Add question'}).click();
  await expect(page.getByRole('textbox', {name: 'Question 1'})).toBeFocused();
  await page.getByRole('textbox', {name: 'Question 1'}).fill('What is your deadline?');

  await page.getByRole('button', {name: 'Contact buttons'}).click();
  await page.getByRole('button', {name: 'Add contact button'}).click();
  const contact = page.getByRole('group', {name: 'Contact button 1'});
  const type = contact.getByRole('combobox', {name: 'Type'});
  await expect(type).toBeFocused();
  await type.press('Enter');
  await expect(page.getByRole('option', {name: 'Telegram'})).toBeVisible();
  await expect(page.getByRole('option', {name: 'Telegram'}).locator('svg[aria-hidden="true"]')).toHaveCount(1);
  await page.getByRole('option', {name: 'Telegram'}).click();
  await contact.getByRole('textbox', {name: 'Telegram username'}).fill('@studio');
  await contact.getByRole('textbox', {name: 'Button label'}).fill('Message our studio');
  await expect(contact.getByText('Message our studio')).toBeVisible();

  const contactLayout = await contact.evaluate(element => {
    const box = element.getBoundingClientRect();
    // Measure visible interactive controls, not Base UI's hidden select input.
    const controls = Array.from(element.querySelectorAll('input[data-slot="input"], button[aria-label], [role=combobox]'));
    return {
      overflow: element.scrollWidth - element.clientWidth,
      minControlHeight: Math.min(...controls.map(control => control.getBoundingClientRect().height)),
      fitsViewport: box.left >= 0 && box.right <= window.innerWidth + 1,
    };
  });
  expect(contactLayout.overflow).toBeLessThanOrEqual(1);
  expect(contactLayout.minControlHeight).toBeGreaterThanOrEqual(44);
  expect(contactLayout.fitsViewport).toBe(true);

  const contactScreenshot = testInfo.outputPath('service-contacts-' + width + 'px.png');
  await page.screenshot({path: contactScreenshot});
  await testInfo.attach('Service contacts ' + width + 'px', {
    path: contactScreenshot,
    contentType: 'image/png',
  });
}
