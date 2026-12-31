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

const isolatedDashboardQA =
  process.env.LINKET_ISOLATED_E2E === '1' &&
  process.env.APP_ENV === 'testing' &&
  process.env.DB_DATABASE === 'belink_test' &&
  process.env.E2E_BASE_URL === 'http://127.0.0.1:8081';

test('cold Overview starts one sales request while the lazy page module is still downloading', async ({page}) => {
  test.skip(!isolatedDashboardQA, 'Use only isolated loopback browser QA and synthetic accounts');
  test.setTimeout(90_000);
  await page.setViewportSize({width: 390, height: 844});
  await signIn(page);

  // Route interception disables the browser HTTP cache for the cold reload.
  // Hold the Overview chunk while allowing the genuine synthetic API to run.
  let chunkRequests = 0;
  let salesRequests = 0;
  let releaseChunk: () => void = () => {};
  let releaseSales: () => void = () => {};
  const chunkGate = new Promise<void>(resolve => {releaseChunk = resolve;});
  const salesGate = new Promise<void>(resolve => {releaseSales = resolve;});
  await page.route('**/build/assets/dashboard-home-page-*.js*', async route => {
    chunkRequests++;
    await chunkGate;
    await route.continue();
  });
  await page.route('**/api/v1/storefront/direct-orders?*', async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get('per_page') === '5') {
      salesRequests++;
      await salesGate;
    }
    await route.continue();
  });

  try {
    await page.goto('/dashboard', {waitUntil: 'commit'});
    await expect.poll(() => chunkRequests, {timeout: 25_000}).toBeGreaterThan(0);
    await expect.poll(() => salesRequests, {
      timeout: 20_000,
      message: 'Sales I/O must start before the held Overview chunk is released',
    }).toBe(1);
    releaseChunk();
    const summary = page.getByRole('region', {name: 'Sales summary'});
    await expect(summary).toBeVisible({timeout: 25_000});
    await expect(summary.locator('[data-slot="skeleton"]').first()).toBeVisible();
    const response = page.waitForResponse(r =>
      new URL(r.url()).pathname === '/api/v1/storefront/direct-orders' &&
      new URL(r.url()).searchParams.get('per_page') === '5' && r.request().method() === 'GET',
    );
    releaseSales();
    expect((await response).ok()).toBe(true);
    await expect(summary.locator('[data-slot="skeleton"]')).toHaveCount(0);
    // Prefetch and all three Overview observers share one in-flight read.
    expect(salesRequests).toBe(1);
  } finally {
    releaseChunk();
    releaseSales();
  }
});

type RouteAcceptance = {
  path: string;
  title: string;
  reads: string[];
  ready: (page: Page) => Locator;
};

// These markers are data-dependent, not simply the page shell. The fixture
// creates a verified synthetic creator, storefront, products and empty inbox.
const acceptanceRoutes: RouteAcceptance[] = [
  {
    path: '/dashboard', title: 'Overview',
    reads: ['/api/v1/storefront/direct-orders'],
    ready: page => page.getByRole('region', {name: 'Sales summary'}),
  },
  {
    path: '/dashboard/stores', title: 'My Store',
    reads: ['/api/v1/stores'],
    ready: page => page.getByText('E2E Buyer Store', {exact: true}),
  },
  {
    path: '/dashboard/items', title: 'My Items',
    reads: ['/api/v1/items'],
    ready: page => page.getByText('E2E Buyer Digital Guide', {exact: true}),
  },
  {
    path: '/dashboard/services', title: 'My Services',
    reads: ['/api/v1/services', '/api/v1/stores'],
    ready: page => page.getByText('Create your first service', {exact: true}),
  },
  {
    path: '/dashboard/orders', title: 'Orders & Sales',
    reads: ['/api/v1/storefront/direct-orders'],
    ready: page => page.getByText('No orders found', {exact: true}),
  },
  {
    path: '/dashboard/withdrawals', title: 'Withdrawals',
    reads: ['/api/v1/items/sales', '/api/v1/items/payout-requests', '/api/v1/items/payout-methods'],
    ready: page => page.getByText('No withdrawals yet', {exact: true}),
  },
  {
    path: '/dashboard/insights', title: 'Insights',
    reads: ['/api/v1/tracked-events/report'],
    ready: page => page.getByText('Engagements over time', {exact: true}),
  },
  {
    path: '/dashboard/pixels', title: 'Tracking pixels',
    reads: ['/api/v1/tp'],
    ready: page => page.getByText('No tracking pixels yet', {exact: true}),
  },
  {
    path: '/dashboard/messages', title: 'Messages',
    reads: ['/api/v1/messaging/conversations'],
    ready: page => page.getByText('No conversations yet', {exact: true}),
  },
  {
    path: '/account/purchases', title: 'Purchases',
    reads: ['/api/v1/account/purchases/library'],
    ready: page => page.getByText('Recover purchases made with another email', {exact: true}),
  },
  {
    path: '/account-settings/general', title: 'General',
    reads: ['/api/v1/account-settings'],
    ready: page => page.getByRole('button', {name: 'Profile image', exact: true}),
  },
];

async function verifyAuthenticatedRoute(page: Page, route: RouteAcceptance) {
  await test.step(route.path, async () => {
    // A cold document navigation exercises the actual API rather than
    // mistaking cached UI or an empty state on a failed request for readiness.
    const statuses = new Map<string, number>();
    const recordResponse = (response: import('@playwright/test').Response) => {
      const path = new URL(response.url()).pathname;
      if (response.request().method() === 'GET' && route.reads.includes(path)) {
        statuses.set(path, response.status());
      }
    };
    page.on('response', recordResponse);
    try {
      await page.goto(route.path);
      await expect(page).toHaveURL(url => url.pathname === route.path);
      await expect(page.locator('[data-slot="section-title"]:visible').first())
        .toContainText(route.title, {timeout: 25_000});
      const marker = route.ready(page).first();
      await expect(marker).toBeVisible({timeout: 25_000});
      // Reports lazy-load when their cards intersect; scroll the first card into view.
      await marker.scrollIntoViewIfNeeded();
      await expect.poll(
        () => route.reads.every(path => {
          const status = statuses.get(path);
          return status !== undefined && status >= 200 && status < 300;
        }),
        {timeout: 25_000, message: 'Required API reads must succeed for ' + route.path},
      ).toBe(true);
      await waitForVisibleContent(page);
      await expect(page.getByText('There was an issue loading this page')).toHaveCount(0);
      await expect(page.getByText('Unable to load analytics')).toHaveCount(0);
      await expect(page.getByRole('button', {name: 'Retry', exact: true}).filter({visible: true})).toHaveCount(0);
      await noDocumentOverflow(page);
    } finally {
      page.off('response', recordResponse);
    }
  });
}

for (const width of [1440, 390]) {
  test('authenticated route readiness matrix at ' + width + 'px', async ({page}) => {
    test.skip(!isolatedDashboardQA, 'Requires disposable belink_test and loopback server');
    test.setTimeout(180_000);
    await page.setViewportSize({width, height: 900});
    await signIn(page);
    for (const route of acceptanceRoutes) await verifyAuthenticatedRoute(page, route);
  });
}

test('messages distinguishes failed inbox fetch from an empty inbox and retries without reload', async ({page}) => {
  test.skip(!isolatedDashboardQA, 'Requires disposable belink_test and loopback server');
  await signIn(page);
  let outage = true;
  await page.route('**/api/v1/messaging/conversations?*', route => outage
    ? route.fulfill({status: 503, contentType: 'application/json', body: '{"message":"Synthetic outage"}'})
    : route.continue(),
  );
  await page.goto('/dashboard/messages');
  await expect(page.getByText('Unable to load conversations')).toBeVisible({timeout: 20_000});
  await expect(page.getByText('No conversations yet')).toHaveCount(0);
  await page.evaluate(() => { document.body.dataset.inboxRetry = 'same-document'; });
  outage = false;
  await page.getByRole('button', {name: 'Retry', exact: true}).click();
  await expect(page.getByText('No conversations yet')).toBeVisible();
  await expect(page.getByText('Unable to load conversations')).toHaveCount(0);
  expect(await page.locator('body').getAttribute('data-inbox-retry')).toBe('same-document');
});

test('tracking pixels replaces the previous title and exposes its H1 during SPA navigation', async ({page}) => {
  test.skip(!isolatedDashboardQA, 'Requires disposable belink_test and loopback server');
  await page.setViewportSize({width: 1440, height: 900});
  await signIn(page);
  await page.goto('/dashboard/withdrawals');
  await expect(page.getByRole('heading', {name: /^Withdrawals/})).toBeVisible();
  await expect(page).toHaveTitle(/^Withdrawals - /);
  await page.evaluate(() => { document.body.dataset.pixelsNavigation = 'same-document'; });

  await page.getByRole('navigation', {name: 'Main navigation'})
    .getByRole('link', {name: 'Tracking pixels', exact: true}).click();
  await expect(page).toHaveURL(/\/dashboard\/pixels(?:\?|$)/);
  await expect(page.getByRole('heading', {level: 1, name: 'Tracking pixels', exact: true})).toBeVisible();
  await expect(page).toHaveTitle(/^Tracking pixels - /);
  await expect(page.getByRole('button', {name: 'About tracking pixels'})).toBeVisible();
  await expect(page.getByText('No tracking pixels yet')).toBeVisible();
  expect(await page.locator('body').getAttribute('data-pixels-navigation')).toBe('same-document');
});
