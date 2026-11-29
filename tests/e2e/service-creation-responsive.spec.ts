import {expect, test, type Locator, type Page, type TestInfo} from '@playwright/test';
import {selectCreatorStep} from './creator-steps-helper';

/**
 * Authenticated Service Creation QA against the isolated Laravel test server.
 * Never point this suite at production; it intentionally exercises creator
 * writes only when the disposable test database guard is present.
 */
const isIsolated = process.env.LINKET_ISOLATED_E2E === '1'
  && process.env.APP_ENV === 'testing'
  && process.env.DB_DATABASE === 'belink_test'
  && process.env.E2E_BASE_URL === 'http://127.0.0.1:8081';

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

function serviceStepControl(page: Page, width: number): Locator {
  return width < 1280
    ? page.locator('[data-slot="creator-steps-mobile"]')
    : page.getByRole('navigation', {name: 'Service creation steps'});
}

async function verifyMobileStepControls(page: Page, steps: Locator) {
  await expect(steps.getByRole('progressbar', {name: 'Service creation steps'}))
    .toHaveAttribute('aria-valuenow', '25');
  const picker = steps.getByRole('combobox', {name: 'Jump to step'});
  await expect(picker).toContainText('Details');
  await picker.click();
  for (const label of ['Details', 'Media', 'Packages', 'Settings']) {
    await expect(page.getByRole('option', {name: label, exact: true})).toBeVisible();
  }
  await page.keyboard.press('Escape');
}

async function verifyDesktopStepControls(steps: Locator) {
  for (const [i, label] of ['Details', 'Media', 'Packages', 'Settings'].entries()) {
    await expect(steps.getByRole('button', {name: `${label}, step ${i + 1} of 4`})).toBeVisible();
  }
  await expect(steps.getByRole('button', {name: 'Details, step 1 of 4'}))
    .toHaveAttribute('aria-current', 'step');
}

async function verifyServiceStepControls(page: Page, steps: Locator, width: number) {
  await expect(steps).toBeVisible();
  if (width < 1280) {
    await verifyMobileStepControls(page, steps);
    return;
  }
  await verifyDesktopStepControls(steps);
}

async function verifyResponsiveServiceSetup(
  page: Page,
  steps: Locator,
  width: number,
  testInfo: TestInfo,
) {
  // The selected stage is known to be mounted here. Missing DOM owners should
  // fail the browser test immediately instead of silently skipping layout QA.
  const layout = await steps.evaluate(navigation => {
    const content = navigation.closest('[data-slot="section-content"]')!;
    const basics = document.getElementById('service-step-basics')!;
    const list = navigation.querySelector('ol');
    const rail = navigation.getBoundingClientRect();
    const form = basics.getBoundingClientRect();
    return {
      gutterLeft: content.getBoundingClientRect().left
        + Number.parseFloat(getComputedStyle(content).paddingLeft),
      stepperLeft: rail.left,
      stepperRight: rail.right,
      stepperBottom: rail.bottom,
      formLeft: form.left,
      formTop: form.top,
      formWidth: form.width,
      columns: list ? getComputedStyle(list).gridTemplateColumns.split(' ').length : null,
    };
  });

  expect(Math.abs(layout.stepperLeft - layout.gutterLeft),
    'Builder rail aligns with the dashboard content gutter').toBeLessThanOrEqual(2);
  if (width >= 1280) {
    expect(layout.columns, 'Desktop step navigation uses a vertical rail').toBe(1);
    expect(layout.formLeft - layout.stepperRight,
      'Desktop editor starts beside the rail with breathing room').toBeGreaterThanOrEqual(12);
    expect(layout.formWidth,
      'The editor still has enough room for a three-tier comparison').toBeGreaterThan(480);
  } else {
    expect(Math.abs(layout.formLeft - layout.stepperLeft),
      'The phone and tablet editor aligns beneath navigation').toBeLessThanOrEqual(2);
    expect(layout.formTop - layout.stepperBottom,
      'The editor follows rather than overlaps the navigation').toBeGreaterThanOrEqual(8);
  }

  const setupScreenshot = testInfo.outputPath(`service-setup-${width}px.png`);
  await page.screenshot({path: setupScreenshot, fullPage: true});
  await testInfo.attach(`Service setup ${width}px`, {
    path: setupScreenshot,
    contentType: 'image/png',
  });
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

  for (const viewport of [
    {name: '320px reflow', width: 320, height: 900},
    {name: '360px mobile', width: 360, height: 800},
    {name: '375px mobile', width: 375, height: 812},
    {name: '430px large phone', width: 430, height: 932},
    {name: '768px tablet', width: 768, height: 1024},
    {name: '1024px small desktop', width: 1024, height: 768},
    {name: '1440px desktop', width: 1440, height: 900},
  ]) {
    test(`${viewport.name}: readable editor and keyboard-safe customer preview`, async ({page}, testInfo) => {
      await page.setViewportSize({width: viewport.width, height: viewport.height});
      await signIn(page);
      await page.goto('/dashboard/services/new');

      const heading = page.getByRole('heading', {name: 'Create a service', level: 1});
      await expect(heading).toBeVisible();
      const steps = serviceStepControl(page, viewport.width);
      await verifyServiceStepControls(page, steps, viewport.width);

      await verifyResponsiveServiceSetup(page, steps, viewport.width, testInfo);

      await verifyServiceBreadcrumb(page);

      // Moving between stages is local-only and retains unsaved details.
      await page.locator('#title').fill('E2E preview draft');
      await selectCreatorStep(page, 'Media', 2);
      await expect(page.getByRole('heading', {name: 'Media and links'})).toBeVisible();
      await selectCreatorStep(page, 'Packages', 3);
      await expect(page.getByRole('heading', {name: 'Packages'})).toBeVisible();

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

      const packageScreenshot = testInfo.outputPath('service-packages-' + viewport.width + 'px.png');
      await page.screenshot({path: packageScreenshot, fullPage: true});
      await testInfo.attach('Service packages ' + viewport.width + 'px', {
        path: packageScreenshot,
        contentType: 'image/png',
      });

      await selectCreatorStep(page, 'Settings', 4);
      await expect(page.getByRole('heading', {name: 'FAQ'})).toBeVisible();
      await selectCreatorStep(page, 'Details', 1);
      await expect(page.locator('#title')).toHaveValue('E2E preview draft');
      await selectCreatorStep(page, 'Packages', 3);
      await expect(page.getByRole('region', {name: 'Basic package details'})
        .getByRole('textbox', {name: 'Delivery days'})).toHaveValue('5');
      await expect(page.getByRole('checkbox', {name: 'Include Vector source files in Standard'}))
        .toHaveAttribute('aria-checked', 'true');
      await selectCreatorStep(page, 'Details', 1);
      // Capture scroll ownership if this assertion fails. Do not scroll the
      // page from the test: that would conceal a real navigation regression.
      if (viewport.width === 320) {
        const layout = await steps.evaluate(navigation => {
          const ancestors: Array<Record<string, string | number>> = [];
          let current: Element | null = navigation;
          while (current && ancestors.length < 12) {
            const rect = current.getBoundingClientRect();
            const style = getComputedStyle(current);
            ancestors.push({
              tag: current.tagName,
              slot: current.getAttribute('data-slot') ?? '',
              overflowY: style.overflowY,
              top: Math.round(rect.top),
              bottom: Math.round(rect.bottom),
              scrollTop: current.scrollTop,
              scrollHeight: current.scrollHeight,
              clientHeight: current.clientHeight,
            });
            current = current.parentElement;
          }
          return {
            focus: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName,
            viewportHeight: window.innerHeight,
            windowScrollY: window.scrollY,
            documentScrollTop: document.scrollingElement?.scrollTop,
            ancestors,
          };
        });
        console.info('SERVICE_STEP_SCROLL_DIAGNOSTIC', JSON.stringify(layout));
      }
      // A stage change must return the creator to visible navigation, even
      // after the previous long form has been scrolled.
      await expect(steps).toBeInViewport({ratio: 0.5});
      await expect(page.getByRole('heading', {name: 'Basics'})).toBeInViewport();

      const horizontalOverflow = await page.evaluate(() =>
        Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      );
      expect(horizontalOverflow, `No page overflow at ${viewport.width}px`).toBeLessThanOrEqual(1);

      const preview = page.getByRole('button', {name: 'Preview', exact: true});
      await expect(preview).toBeVisible();
      await preview.click();
      const dialog = page.getByRole('dialog', {name: 'Customer preview'});
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('E2E preview draft')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(preview).toBeFocused();

      const screenshot = testInfo.outputPath(`service-create-${viewport.width}px.png`);
      await page.screenshot({path: screenshot, fullPage: true});
      await testInfo.attach(`Service create ${viewport.width}px`, {
        path: screenshot,
        contentType: 'image/png',
      });
    });
  }

  test('a temporary storefront API failure shows Retry without making a service', async ({page}) => {
    await signIn(page);
    let outageActive = true;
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
        && url.searchParams.get('per_page') === '100',
      async route => {
        interceptedStoreRequests++;
        if (outageActive) {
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

    await page.goto('/dashboard/services/new');
    await expect(page.getByText('Unable to load service')).toBeVisible();
    await expect(page.getByRole('button', {name: 'Try again'})).toBeVisible();
    expect(interceptedStoreRequests).toBeGreaterThan(0);
    await expect(page.getByText('Create a storefront first')).toHaveCount(0);

    outageActive = false;
    await page.getByRole('button', {name: 'Try again'}).click();
    await expect(page.getByRole('heading', {name: 'Create a service', level: 1})).toBeVisible();
    await expect(page.getByRole('button', {name: 'Preview', exact: true})).toBeVisible();
    expect(interceptedStoreRequests).toBeGreaterThan(1);
    expect(attemptedCreates).toBe(0);
  });

  test('isolated creator publishes an optional-package service then edits and deletes it', async ({page}) => {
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
  });
});
