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

// Read the same built manifest for both route entry strategies. This measures
// the emitted static JS closure, including the route and shell, not merely a
// source-level import count. Browser timings below are separate observations.
test('creator cold entry has a smaller built JS graph on common routes', async () => {
  test.skip(!isolatedDashboardQA, 'Requires isolated production Vite build');
  const {readFileSync} = await import('node:fs');
  const {gzipSync} = await import('node:zlib');
  const manifest: Record<string, {file: string; imports?: string[]}> =
    JSON.parse(readFileSync('public/build/manifest.json', 'utf8'));
  const prefix = 'resources/client/';
  function measure(entries: string[]) {
    const keys = new Set<string>();
    const files = new Set<string>();
    function visit(key: string) {
      if (keys.has(key)) return;
      keys.add(key);
      const asset = manifest[key];
      if (!asset) throw new Error('Missing Vite manifest entry: ' + key);
      if (asset.file.endsWith('.js')) files.add(asset.file);
      for (const imported of asset.imports ?? []) visit(imported);
    }
    entries.forEach(visit);
    const sizes = [...files].map(file => ({
      file,
      gzipBytes: gzipSync(readFileSync('public/build/' + file)).length,
    }));
    return {
      chunks: files.size,
      gzipBytes: sizes.reduce((sum, asset) => sum + asset.gzipBytes, 0),
      largest: sizes.sort((a, b) => b.gzipBytes - a.gzipBytes).slice(0, 8),
      richTextEntryInInitialGraph: [...files].some(file => /^assets\/creation-rich-text-editor-[\w-]+\.js$/.test(file)),
    };
  }

  for (const route of [
    'dashboard/dashboard-home-page.tsx',
    'dashboard/digital-products/digital-product-form-page.tsx',
    'dashboard/courses/create-course-page.tsx',
    'dashboard/courses/course-builder-page.tsx',
    'dashboard/services/service-form-page.tsx',
  ]) {
    const shared = ['main.tsx', 'dashboard/layout/app-dasbboard-layout.tsx', route];
    const full = measure([...shared, 'full-application.tsx'].map(path => prefix + path));
    const creator = measure([...shared, 'creator-dashboard-app.tsx'].map(path => prefix + path));
    console.log('CREATOR_ENTRY_BUILD', JSON.stringify({route, full, creator}));
    expect(creator.gzipBytes, route + ' initial compressed JS').toBeLessThan(full.gzipBytes);
    expect(creator.richTextEntryInInitialGraph, route + ' lazy editor entry').toBe(false);
  }

  const builderEntries = ['main.tsx', 'creator-dashboard-app.tsx', 'dashboard/layout/app-dasbboard-layout.tsx', 'dashboard/courses/course-builder-page.tsx'].map(path => prefix + path);
  const initial = measure(builderEntries);
  const withEditor = measure([...builderEntries, prefix + 'dashboard/shared/creation-rich-text-editor.tsx']);
  expect(initial.richTextEntryInInitialGraph).toBe(false);
  expect(withEditor.richTextEntryInInitialGraph).toBe(true);
  expect(initial.gzipBytes).toBeLessThan(withEditor.gzipBytes);
  console.log('COURSE_BUILDER_ENTRY_BUILD', JSON.stringify({
    initialBytes: initial.gzipBytes,
    withEditorBytes: withEditor.gzipBytes,
    deferredBytes: withEditor.gzipBytes - initial.gzipBytes,
  }));
});

const coldCreatorCases = [
  {path: '/dashboard', ready: (page: Page) => page.getByRole('region', {name: 'Sales summary'}), editor: false},
  {path: '/dashboard/items/new/digital?price_cents=12000&billing=paid', ready: (page: Page) => page.locator('#product-title'), editor: true},
  {path: '/dashboard/items/new/course', ready: (page: Page) => page.locator('#course-title'), editor: true},
  {path: '/dashboard/services/new', ready: (page: Page) => page.locator('#title'), editor: true},
];

async function benchmarkColdCreator(page: Page, target: (typeof coldCreatorCases)[number], width: number) {
  await page.goto(target.path, {waitUntil: 'commit'});
  await expect(page).toHaveURL(url => url.pathname + url.search === target.path);
  const ready = target.ready(page);
  await expect(ready).toBeVisible({timeout: 30000});
  if (target.editor) {
    await expect(ready).toBeEditable();
  } else {
    await expect(ready.locator('[data-slot="skeleton"]')).toHaveCount(0, {timeout: 30000});
  }
  const metrics = await page.evaluate(() => {
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const scripts = resources.filter(resource => /\/build\/assets\/[^?]+\.js(?:\?|$)/.test(resource.name));
    return {
      readyMs: Math.round(performance.now()),
      jsRequests: scripts.length,
      jsEncodedBodyBytes: scripts.reduce((sum, script) => sum + script.encodedBodySize, 0),
    };
  });
  console.log('CREATOR_ENTRY_BROWSER', JSON.stringify({route: target.path, width, latencyMs: 120, downloadKiBps: 240, ...metrics}));
  await expect(page.getByText('There was an issue loading this page')).toHaveCount(0);
  await noDocumentOverflow(page);
}

for (const width of [390, 1440]) {
  test('cold creator routes remain usable without the full application at ' + width + 'px', async ({page}) => {
    test.skip(!isolatedDashboardQA, 'Requires disposable belink_test and loopback server');
    test.setTimeout(240000);
    await page.setViewportSize({width, height: 900});
    await signIn(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', {cacheDisabled: true});
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 120, downloadThroughput: 240 * 1024,
      uploadThroughput: 90 * 1024,
    });
    // Block rather than merely slow the unrelated graph. A cold route must
    // never request it, including via eager Vite modulepreload.
    const fullGraph = /\/build\/assets\/(?:full-application|app-router)-[^/]+\.js(?:\?.*)?$/;
    const attempted: string[] = [];
    cdp.on('Network.requestWillBeSent', event => {
      if (fullGraph.test(event.request.url)) attempted.push(event.request.url);
    });
    const abort = (route: import('@playwright/test').Route) => route.abort();
    await page.route(fullGraph, abort);
    try {
      for (const target of coldCreatorCases) {
        await benchmarkColdCreator(page, target, width);
        expect(attempted, target.path).toEqual([]);
      }
      if (width === 390) {
        await verifyColdCreatorAliasesAndPreview(page);
        expect(attempted, 'legacy aliases and private preview').toEqual([]);
      }
    } finally {
      await page.unroute(fullGraph, abort);
      await cdp.detach();
    }
  });
}


async function verifyColdCreatorAliasesAndPreview(page: Page) {
  await page.goto('/dashboard/biolinks', {waitUntil: 'commit'});
  await expect(page).toHaveURL(/\/dashboard\/stores$/, {timeout: 30000});
  await expect(page.getByRole('heading', {name: 'My Store'})).toBeVisible({timeout: 30000});

  await page.goto('/dashboard/items/new/unknown?price_cents=100', {waitUntil: 'commit'});
  await expect(page).toHaveURL(/\/dashboard\/items\/new$/, {timeout: 30000});
  await expect(page.getByRole('heading', {name: 'What are you selling?'})).toBeVisible({timeout: 30000});

  const productId = process.env.LINKET_E2E_COURSE_ID;
  if (!productId || !/^\d+$/.test(productId)) throw new Error('Missing isolated course fixture');
  await page.goto(`/dashboard/items/${productId}/course/preview`, {waitUntil: 'commit'});
  await expect(page.getByRole('heading', {level: 1})).toBeVisible({timeout: 30000});
  await expect(page.locator('[data-slot="section-header"]')).toHaveCount(0);
  await expect(page.getByRole('link', {name: 'Back to builder'})).toBeVisible();
  await expect(page.getByRole('button', {name: /Buy now|Get for free/})).toBeDisabled();
}

test('direct creator entry preserves same-document account navigation, history and logout', async ({page}) => {
  test.skip(!isolatedDashboardQA, 'Requires disposable belink_test and loopback server');
  test.setTimeout(90000);
  await page.setViewportSize({width: 390, height: 844});
  await signIn(page);
  await page.goto('/dashboard');
  await expect(page.getByRole('region', {name: 'Sales summary'})).toBeVisible();
  const locale = await page.locator('html').getAttribute('lang');
  expect(locale).toBeTruthy();
  await page.evaluate(() => { document.documentElement.dataset.creatorEntry = 'same-document'; });

  await page.getByRole('button', {name: 'Account', exact: true}).click();
  await page.getByRole('menuitem', {name: 'Purchases', exact: true}).click();
  await expect(page).toHaveURL(/\/account\/purchases(?:\?|$)/);
  await expect(page.getByText('Recover purchases made with another email', {exact: true})).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-creator-entry', 'same-document');
  await expect(page.locator('html')).toHaveAttribute('lang', locale!);

  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('region', {name: 'Sales summary'})).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-creator-entry', 'same-document');

  await page.getByRole('button', {name: 'Account', exact: true}).click();
  await page.getByRole('menuitem', {name: 'Log out', exact: true}).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', {name: 'Login to your account'})).toBeVisible();

  await page.goto('/dashboard/items/new/digital', {waitUntil: 'commit'});
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('#product-title')).toHaveCount(0);
});


test('overview summary remains usable while trend module is delayed or fails', async ({page}) => {
  test.skip(!isolatedDashboardQA, 'Requires disposable belink_test and loopback server');
  test.setTimeout(120_000);
  const {readFileSync} = await import('node:fs');
  const manifest: Record<string, {file: string}> =
    JSON.parse(readFileSync('public/build/manifest.json', 'utf8'));
  const chartFile = manifest['resources/client/dashboard/dashboard-trend-charts.tsx']?.file;
  expect(chartFile, 'Deferred chart must have its own emitted module').toBeTruthy();
  await page.setViewportSize({width: 390, height: 844});
  await signIn(page);

  // Ensure the report is populated even if the fixture has no sales during
  // the selected week. The authenticated server response is otherwise intact.
  await page.route('**/api/v1/storefront/direct-orders?*', async route => {
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    const body = await response.json();
    const from = new URL(route.request().url()).searchParams.get('from');
    expect(from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await route.fulfill({response, json: {
      ...body, sales_trend: [{date: from, amount_cents: 4200}],
    }});
  });

  let releaseChart!: () => void;
  const gate = new Promise<void>(resolve => {releaseChart = resolve;});
  let chartAttempts = 0;
  await page.route(url => url.pathname === '/build/' + chartFile, async route => {
    chartAttempts += 1;
    if (chartAttempts === 1) {
      await gate;
      return route.abort();
    }
    return route.continue();
  });

  try {
    const start = Date.now();
    await page.goto('/dashboard', {waitUntil: 'commit'});
    const summary = page.getByRole('region', {name: 'Sales summary'});
    await expect(summary).toBeVisible({timeout: 30_000});
    await expect(summary.locator('[data-slot="skeleton"]')).toHaveCount(0);
    await expect(page.getByText('Sales trend', {exact: true})).toBeVisible();
    await expect.poll(() => chartAttempts).toBe(1);
    console.log('DASHBOARD_CHART_ISOLATION', JSON.stringify({summaryReadyMs: Date.now() - start, chartStillBlocked: true, width: 390}));
    await page.evaluate(() => {document.documentElement.dataset.chartFailure = 'same-document';});
    releaseChart();
    const chartError = page.getByRole('alert').filter({hasText: 'Unable to load chart'}).first();
    await expect(chartError).toBeVisible({timeout: 30_000});
    await expect(summary).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-chart-failure', 'same-document');
    await expect(page.getByText('There was an issue loading this page')).toHaveCount(0);
    await chartError.getByRole('button', {name: 'Reload page'}).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-chart-failure', 'same-document');
    await expect(page.locator('#fillSalesTrend')).toBeAttached({timeout: 30_000});
    expect(chartAttempts).toBeGreaterThanOrEqual(2);
    await expect(page.getByText('Unable to load chart')).toHaveCount(0);
    await noDocumentOverflow(page);
  } finally {
    releaseChart();
  }
});

// The emitted crop engine is optional until a creator selects a cover. Hold its
// actual built URL: the editor form must stay usable and a failed import must
// not replace/reload the whole page or discard an unsaved title.
test('creation cover crop loads on demand and local failure preserves form edits', async ({page}) => {
  test.skip(!isolatedDashboardQA, 'Requires isolated production Vite build');
  test.setTimeout(90000);
  const {readFileSync} = await import('node:fs');
  const manifest: Record<string, {file: string}> =
    JSON.parse(readFileSync('public/build/manifest.json', 'utf8'));
  const cropFiles = [...new Set(Object.values(manifest).map(asset => asset.file))]
    .filter(file => /^assets\/image-crop-[\w-]+\.js$/.test(file));
  expect(cropFiles, 'one emitted crop engine JS chunk').toHaveLength(1);
  const cropUrl = '**/build/' + cropFiles[0];
  await page.setViewportSize({width: 390, height: 900});
  await signIn(page);
  let attempted = 0;
  let finish: (() => void) | undefined;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  const blockCrop = async (route: import('@playwright/test').Route) => {
    attempted++;
    await gate;
    await route.abort();
  };
  await page.route(cropUrl, blockCrop);
  try {
    await page.goto('/dashboard/items/new/digital');
    const title = page.locator('#product-title');
    await expect(title).toBeEditable({timeout: 30000});
    await title.fill('Unsaved cover isolation title');
    expect(attempted).toBe(0);
    const png = Buffer.from(await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 360;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#235ddc'; ctx.fillRect(0, 0, 640, 360);
      return canvas.toDataURL('image/png').split(',')[1];
    }), 'base64');
    const file = {name: 'isolated-cover.png', mimeType: 'image/png', buffer: png};
    await page.locator('input[type="file"][aria-label="Cover image"]').setInputFiles(file);
    const dialog = page.getByRole('dialog', {name: 'Cover image'});
    await expect(dialog.getByRole('status')).toContainText('Loading image editor');
    await expect.poll(() => attempted).toBeGreaterThan(0);
    finish!();
    await expect(dialog.getByRole('alert')).toContainText('Could not load the image editor');
    await dialog.getByRole('button', {name: 'Cancel'}).click();
    await expect(dialog).toHaveCount(0);
    await expect(title).toHaveValue('Unsaved cover isolation title');
    await expect(page.getByText('There was an issue loading this page')).toHaveCount(0);
    await page.unroute(cropUrl, blockCrop);
    // A fresh document recovers even if the browser cached a failed import.
    await page.reload();
    await expect(title).toBeEditable({timeout: 30000});
    await page.locator('input[type="file"][aria-label="Cover image"]').setInputFiles(file);
    await expect(dialog.getByRole('button', {name: 'Apply crop'})).toBeVisible();
    await expect(dialog.getByRole('slider', {name: 'Zoom'})).toBeVisible();
    await dialog.getByRole('button', {name: 'Cancel'}).click();
    await expect(dialog).toHaveCount(0);
    await expect(title).toBeEditable();
    console.log('CREATION_CROP_ISOLATION', JSON.stringify({width: 390, attempted, titlePreserved: true, retryRecovered: true}));
  } finally {
    finish!();
    await page.unroute(cropUrl, blockCrop);
  }
});

test('creation forms remain usable while the rich description engine loads', async ({page}) => {
  test.skip(!isolatedDashboardQA, 'Requires isolated production Vite build');
  test.setTimeout(120000);
  const {readFileSync} = await import('node:fs');
  const manifest: Record<string, {file: string}> =
    JSON.parse(readFileSync('public/build/manifest.json', 'utf8'));
  const engineFiles = [...new Set(Object.values(manifest).map(asset => asset.file))]
    .filter(file => /^assets\/creation-rich-text-editor-[\w-]+\.js$/.test(file));
  expect(engineFiles, 'one emitted lazy rich text entry').toHaveLength(1);
  const engineUrl = '**/build/' + engineFiles[0];
  await signIn(page);

  const cases = [
    {path: '/dashboard/items/new/digital', title: '#product-title', focusEditor: false},
    {path: '/dashboard/items/new/course', title: '#course-title', focusEditor: false},
    {path: '/dashboard/services/new', title: '#title', focusEditor: true},
  ];
  for (const target of cases) {
    const editorPage = await page.context().newPage();
    await editorPage.setViewportSize({width: 390, height: 900});
    let attempted = 0;
    let release!: () => void;
    const gate = new Promise<void>(resolve => {release = resolve;});
    const hold = async (route: import('@playwright/test').Route) => {
      attempted++;
      await gate;
      await route.continue();
    };
    await editorPage.route(engineUrl, hold);
    try {
      await editorPage.goto(target.path, {waitUntil: 'commit'});
      const title = editorPage.locator(target.title);
      await expect(title).toBeEditable({timeout: 30000});
      await title.fill('Keep unsaved title');
      await expect(editorPage.getByText('Loading description editor…')).toBeVisible();
      await expect.poll(() => attempted).toBeGreaterThan(0);
      await expect(editorPage.locator('.ProseMirror')).toHaveCount(0);
      if (target.focusEditor) {
        const fallback = editorPage.locator('#description');
        await fallback.focus();
        await expect(fallback).toBeFocused();
      }
      release();
      const editor = editorPage.locator('.ProseMirror').first();
      await expect(editor).toBeEditable({timeout: 30000});
      if (target.focusEditor) await expect(editor).toBeFocused();
      else await expect(title).toBeFocused();
      await editor.click();
      await editor.pressSequentially('A real description');
      await expect(editor).toContainText('A real description');
      await expect(title).toHaveValue('Keep unsaved title');
      await expect(editorPage.getByText('There was an issue loading this page')).toHaveCount(0);
      console.log('CREATION_RICH_TEXT_ISOLATION', JSON.stringify({route: target.path, titlePreserved: true, descriptionEditable: true, focusPreserved: true}));
    } finally {
      release();
      await editorPage.unroute(engineUrl, hold);
      await editorPage.close();
    }
  }

  const failurePage = await page.context().newPage();
  await failurePage.setViewportSize({width: 390, height: 900});
  const fail = async (route: import('@playwright/test').Route) => route.abort();
  await failurePage.route(engineUrl, fail);
  try {
    await failurePage.goto('/dashboard/items/new/digital', {waitUntil: 'commit'});
    const title = failurePage.locator('#product-title');
    await expect(title).toBeEditable({timeout: 30000});
    await title.fill('Keep title after editor failure');
    await expect(failurePage.getByRole('alert').filter({hasText: 'Could not load the description editor'})).toBeVisible();
    await expect(failurePage.getByRole('button', {name: 'Retry description editor'})).toBeVisible();
    await expect(title).toHaveValue('Keep title after editor failure');
    await expect(failurePage.getByText('There was an issue loading this page')).toHaveCount(0);
    await title.fill('Still editable after editor failure');
    await expect(title).toHaveValue('Still editable after editor failure');
    console.log('CREATION_RICH_TEXT_FAILURE', JSON.stringify({titlePreserved: true, localFailure: true, formEditable: true}));
  } finally {
    await failurePage.unroute(engineUrl, fail);
    await failurePage.close();
  }
});

test('mobile course curriculum and lesson title are independent of the rich editor download', async ({page}) => {
  test.skip(!isolatedDashboardQA, 'Requires isolated production build and course fixture');
  test.setTimeout(90000);
  const courseId = process.env.LINKET_E2E_COURSE_ID;
  if (!courseId || !/^[1-9]\d*$/.test(courseId)) throw new Error('Missing isolated Course fixture');
  await page.setViewportSize({width: 360, height: 800});
  await signIn(page);
  const {readFileSync} = await import('node:fs');
  const manifest: Record<string, {file: string}> = JSON.parse(readFileSync('public/build/manifest.json', 'utf8'));
  const engineUrl = '**/build/' + manifest['resources/client/dashboard/shared/creation-rich-text-editor.tsx'].file;
  let attempted = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const hold = async (route: import('@playwright/test').Route) => {
    attempted++;
    await gate;
    await route.continue();
  };
  await page.route(engineUrl, hold);
  try {
    await page.goto(`/dashboard/items/${courseId}/course`, {waitUntil: 'commit'});
    const resume = page.getByRole('button', {name: 'Continue editing'});
    await expect(resume).toBeVisible({timeout: 30000});
    await expect(page.locator('.ProseMirror')).toHaveCount(0);
    expect(attempted).toBe(0);
    const curriculumReadyMs = await page.evaluate(() => Math.round(performance.now()));
    await resume.press('Enter');
    await expect(page.getByRole('button', {name: 'Back to curriculum'})).toBeFocused();
    const title = page.getByRole('textbox', {name: 'Lesson title'});
    await expect(title).toBeEditable();
    await title.fill('Unsaved mobile lesson title');
    await expect(page.getByText('Loading lesson editor…')).toBeVisible();
    await expect.poll(() => attempted).toBeGreaterThan(0);
    release();
    const body = page.locator('.ProseMirror:visible').first();
    await expect(body).toBeEditable({timeout: 30000});
    await expect(title).toBeFocused();
    await expect(title).toHaveValue('Unsaved mobile lesson title');
    await page.getByRole('button', {name: 'Back to curriculum'}).press('Enter');
    await expect(resume).toBeFocused();
    await resume.press('Enter');
    await expect(title).toHaveValue('Unsaved mobile lesson title');
    await noDocumentOverflow(page);
    console.log('COURSE_BUILDER_MOBILE_EDITOR', JSON.stringify({curriculumReadyMs, engineRequestedOnlyOnOpen: true, draftPreserved: true, focusPreserved: true}));
  } finally {
    release();
    await page.unroute(engineUrl, hold);
  }
});
