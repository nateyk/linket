import process from 'node:process';
import {
  expect,
  test,
  type Locator,
  type Page,
  type TestInfo,
} from '@playwright/test';

async function signIn(page: Page) {
  await page.goto('/login');
  await page
    .getByRole('textbox', {name: 'Email Address'})
    .fill(
      process.env.LINKET_E2E_CREATOR_EMAIL ?? 'e2e-buyer-creator@example.test',
    );
  await page
    .getByRole('textbox', {name: 'Password'})
    .fill(process.env.LINKET_E2E_CREATOR_PASSWORD ?? 'E2eBuyerCreator!23');
  await page.getByRole('button', {name: 'Login', exact: true}).click();
  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, {timeout: 30_000});
}

async function evidence(page: Page, testInfo: TestInfo, name: string) {
  await testInfo.attach(name, {
    body: await page.screenshot({animations: 'disabled'}),
    contentType: 'image/png',
  });
}

async function noDocumentOverflow(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    )
    .toBeLessThanOrEqual(1);
}

/** Measure the resolved token pair in the browser, including transparent
 * ancestors. The canvas handles oklch and color-mix without guessing values. */
async function textContrast(locator: Locator) {
  return locator.evaluate(node => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', {willReadFrequently: true})!;
    const layers: string[] = [];
    for (let el: Element | null = node; el; el = el.parentElement) {
      layers.unshift(getComputedStyle(el).backgroundColor);
    }
    context.fillStyle = 'white';
    context.fillRect(0, 0, 1, 1);
    for (const color of layers) {
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
    }
    const luminance = () => {
      const [r, g, b] = Array.from(context.getImageData(0, 0, 1, 1).data)
        .slice(0, 3)
        .map(value => {
          const channel = value / 255;
          return channel <= 0.04045
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4;
        });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const background = luminance();
    context.fillStyle = getComputedStyle(node).color;
    context.fillRect(0, 0, 1, 1);
    const foreground = luminance();
    return (
      (Math.max(background, foreground) + 0.05) /
      (Math.min(background, foreground) + 0.05)
    );
  });
}

/** Ignore lazy content below the viewport, but wait for visible loading states
 * before capturing evidence. This keeps the screenshot useful for visual review. */
async function waitForVisibleContent(page: Page) {
  const loading = page
    .locator('[data-slot="skeleton"]:visible')
    .or(
      page
        .getByText(/^Loading (?:data|setup progress)/i)
        .filter({visible: true}),
    );
  await expect
    .poll(
      () =>
        loading.evaluateAll(
          nodes =>
            nodes.filter(node => {
              const {top, bottom} = node.getBoundingClientRect();
              return top < innerHeight && bottom > 0;
            }).length,
        ),
      {timeout: 25_000},
    )
    .toBe(0);
}

async function verifyDesktopWordmark(page: Page) {
  const navbar = page.locator('header[data-slot="navbar"]:visible');
  const logo = navbar.locator('picture img');
  await expect(logo).toBeVisible();
  await expect(logo).toHaveCSS('height', '42px');
  await expect.poll(async () => {
    const [header, image] = await Promise.all([navbar.boundingBox(), logo.boundingBox()]);
    return !!header && !!image && image.width <= 192 && image.width > 0
      && image.x >= header.x && image.x + image.width <= header.x + header.width
      && Math.abs(image.y + image.height / 2 - header.y - header.height / 2) <= 2;
  }).toBe(true);
}

async function verifyDesktopRoutes(page: Page, testInfo: TestInfo) {
  for (const path of [
    '/dashboard',
    '/dashboard/stores',
    '/dashboard/items',
    '/dashboard/services',
    '/dashboard/orders',
    '/dashboard/insights',
    '/account-settings/general',
  ]) {
    await page.goto(path);
    const title = page.locator('[data-slot="section-title"]:visible').first();
    await expect(title).toBeVisible({timeout: 25_000});
    await noDocumentOverflow(page);
    await verifyDesktopWordmark(page);
    expect(
      await textContrast(title),
      path + ' light heading',
    ).toBeGreaterThanOrEqual(4.5);
    await waitForVisibleContent(page);
    await evidence(page, testInfo, 'desktop-' + path.replaceAll('/', '-'));
  }
}

async function verifyProfileAndDarkTheme(page: Page, testInfo: TestInfo) {
  const profile = page.getByRole('button', {
    name: 'Profile image',
    exact: true,
  });
  await expect(profile).toBeVisible();
  const size = await profile.boundingBox();
  expect(size).not.toBeNull();
  expect(Math.abs(size!.width - size!.height)).toBeLessThanOrEqual(1);

  // Exercise the real theme switch (not just rewriting the html class).
  // Wait for the application state and current DOM token values to settle.
  const darkToggle = page.getByRole('button', {name: 'Switch to dark mode'});
  const lightToggle = page.getByRole('button', {name: 'Switch to light mode'});
  if (await darkToggle.isVisible()) await darkToggle.click();
  await expect(lightToggle).toBeVisible();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await verifyDesktopWordmark(page);
  const desktopNav = page.getByRole('navigation', {name: 'Main navigation'});
  const security = desktopNav.getByRole('link', {
    name: 'Security',
    exact: true,
  });
  await expect(security).toBeVisible();
  await expect.poll(() => textContrast(security)).toBeGreaterThanOrEqual(4.5);
  await evidence(page, testInfo, 'account-settings-dark-desktop');
}

async function verifyMobileDrawers(page: Page, testInfo: TestInfo) {
  for (const width of [390, 320]) {
    await page.setViewportSize({width, height: 844});
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    const toggle = page.getByRole('button', {name: 'Expand sidebar'});
    await expect(toggle).toBeVisible();
    await noDocumentOverflow(page);
    await evidence(page, testInfo, 'account-settings-dark-' + width);
    await toggle.click();
    const drawer = page.getByRole('dialog', {name: 'Main navigation'});
    await expect(drawer).toBeVisible();
    const drawerSecurity = drawer.getByRole('link', {
      name: 'Security',
      exact: true,
    });
    await expect(drawerSecurity).toBeVisible();
    // The drawer has a 450ms entrance transition; don't capture it mid-slide.
    await expect
      .poll(async () => Math.abs((await drawer.boundingBox())?.x ?? -999))
      .toBeLessThanOrEqual(1);
    await expect
      .poll(() => textContrast(drawerSecurity))
      .toBeGreaterThanOrEqual(4.5);
    await evidence(page, testInfo, 'account-navigation-dark-' + width);
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  }
}

test('shared dashboard shell, account settings and settled mobile navigation', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1' ||
      process.env.E2E_BASE_URL !== 'http://127.0.0.1:8081',
    'Use only isolated loopback browser QA and synthetic accounts',
  );
  test.setTimeout(120_000);
  await page.setViewportSize({width: 1440, height: 900});
  await signIn(page);

  await verifyDesktopRoutes(page, testInfo);
  await verifyProfileAndDarkTheme(page, testInfo);
  await verifyMobileDrawers(page, testInfo);
});

test('stores renders its shell during a stalled API call and recovers in-place from a transient failure', async ({page}) => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1' ||
      process.env.E2E_BASE_URL !== 'http://127.0.0.1:8081',
    'Use only isolated loopback browser QA and synthetic accounts',
  );
  test.setTimeout(90_000);
  await page.setViewportSize({width: 1440, height: 900});
  await signIn(page);

  let requests = 0;
  let shouldFail = true;
  let releaseFirstRequest: () => void = () => {};
  const firstRequest = new Promise<void>(resolve => { releaseFirstRequest = resolve; });
  await page.route('**/api/v1/stores?*', async route => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get('fields_preset') !== 'dashboard-list' || params.get('per_page') === '100') {
      return route.continue();
    }
    requests++;
    if (requests === 1) await firstRequest;
    if (shouldFail) {
      return route.fulfill({status: 503, contentType: 'application/json', body: '{"message":"Temporary synthetic outage"}'});
    }
    return route.continue();
  });
  try {
    await page.goto('/dashboard/stores', {waitUntil: 'domcontentloaded'});
    await expect(page.getByRole('heading', {name: 'My Store'})).toBeVisible();
    await expect(page.getByText('Loading storefronts')).toBeAttached();
    await expect.poll(() => requests).toBe(1);
    await expect(page.getByText('No storefront yet')).toHaveCount(0);
    await page.evaluate(() => { (window as any).__storesRetryMarker = 'original-document'; });
    releaseFirstRequest();
    await expect(page.getByText('There was an issue loading this page')).toBeVisible({timeout: 20_000});
    await expect(page.getByRole('heading', {name: 'My Store'})).toBeVisible();
    shouldFail = false;
    await page.getByRole('button', {name: 'Retry', exact: true}).click();
    await expect(page.getByRole('button', {name: /^Edit /}).first()).toBeVisible({timeout: 20_000});
    expect(await page.evaluate(() => (window as any).__storesRetryMarker)).toBe('original-document');
    await expect(page.getByText('There was an issue loading this page')).toHaveCount(0);
  } finally {
    releaseFirstRequest();
  }
});
