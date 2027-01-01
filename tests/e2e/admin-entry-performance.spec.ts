import {expect, test, type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const isolated = process.env.LINKET_ISOLATED_E2E === '1' &&
  process.env.APP_ENV === 'testing' &&
  process.env.DB_DATABASE === 'belink_test' &&
  new URL(baseURL).hostname === '127.0.0.1';

const manifest = () => JSON.parse(readFileSync('public/build/manifest.json', 'utf8')) as
  Record<string, {file: string; imports?: string[]}>;

function closure(entries: string[]) {
  const assets = manifest();
  const keys = new Set<string>();
  const files = new Set<string>();
  function visit(key: string) {
    if (keys.has(key)) return;
    keys.add(key);
    const asset = assets[key];
    if (!asset) throw new Error('Missing manifest asset: ' + key);
    if (asset.file.endsWith('.js')) files.add(asset.file);
    for (const dependency of asset.imports ?? []) visit(dependency);
  }
  entries.forEach(visit);
  return {
    chunks: files.size,
    commerceChartInInitialGraph: [...files].some(file => /admin-commerce-trend-charts-/.test(file)),
    gzipBytes: [...files].reduce((sum, file) =>
      sum + gzipSync(readFileSync('public/build/' + file)).length, 0),
  };
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByRole('textbox', {name: 'Email Address'}).fill(email);
  await page.getByRole('textbox', {name: 'Password'}).fill(password);
  await page.getByRole('button', {name: 'Login', exact: true}).click();
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/, {timeout: 30_000});
}

test('admin cold entry has a smaller emitted static graph for Insights and Items', () => {
  test.skip(!isolated, 'Requires isolated production build');
  const shared = ['resources/client/main.tsx', 'common/foundation/resources/client/admin/admin-layout.tsx'];
  for (const [route, pages] of [
    ['Insights', ['resources/client/admin/reports/admin-insights-page-layout.tsx', 'resources/client/admin/reports/admin-commerce-insights.tsx']],
    ['Items', ['resources/client/admin/digital-products/admin-digital-products-page.tsx']],
  ] as const) {
    const full = closure([...shared, ...pages, 'resources/client/full-application.tsx']);
    const admin = closure([...shared, ...pages, 'resources/client/admin-app.tsx']);
    console.log('ADMIN_COLD_BUILD', JSON.stringify({route, full, admin}));
    expect(admin.gzipBytes, route + ' static compressed JS').toBeLessThan(full.gzipBytes);
    expect(admin.commerceChartInInitialGraph, route + ' lazy chart entry').toBe(false);
  }
});

test('real reviewer cold admin Insights and Items load without the unrelated full application', async ({browser}) => {
  test.skip(!isolated, 'Requires disposable belink_test and loopback server');
  test.setTimeout(150_000);
  const password = process.env.LINKET_E2E_REVIEWER_PASSWORD;
  expect(password, 'Temporary isolated reviewer credential').toBeTruthy();
  const context = await browser.newContext({baseURL, viewport: {width: 390, height: 844}});
  const page = await context.newPage();
  try {
    await signIn(page, process.env.LINKET_E2E_REVIEWER_EMAIL ?? 'e2e-product-reviewer@example.test', password!);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', {cacheDisabled: true});
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 120, downloadThroughput: 240 * 1024,
      uploadThroughput: 90 * 1024,
    });
    const fullGraph = /\/build\/assets\/(?:full-application|app-router)-[^/]+\.js(?:\?.*)?$/;
    const attempted: string[] = [];
    await page.route(fullGraph, route => {
      attempted.push(route.request().url());
      return route.abort();
    });
    const cases = [
      {route: '/admin/insights', title: 'Business overview', endpoint: '/api/v1/admin/analytics/commerce'},
      {route: '/admin/items', title: 'Items', endpoint: '/api/v1/admin/items'},
    ];
    for (const {route, title, endpoint} of cases) {
      const response = page.waitForResponse(res => new URL(res.url()).pathname === endpoint);
      await page.goto(route, {waitUntil: 'commit'});
      expect((await response).status()).toBe(200);
      if (route === '/admin/insights') {
        await expect(page.getByRole('heading', {name: title, exact: true})).toBeVisible({timeout: 30_000});
      } else {
        await expect(page.locator('[data-slot="section-title"]:visible').first()).toHaveText(title, {timeout: 30_000});
        await expect(page.getByRole('table').first()).toBeVisible({timeout: 30_000});
      }
      const metrics = await page.evaluate(() => {
        const scripts = (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
          .filter(resource => /\/build\/assets\/[^?]+\.js(?:\?|$)/.test(resource.name));
        return {readyMs: Math.round(performance.now()), jsRequests: scripts.length,
          jsEncodedBodyBytes: scripts.reduce((sum, script) => sum + script.encodedBodySize, 0)};
      });
      console.log('ADMIN_COLD_BROWSER', JSON.stringify({route, width: 390, latencyMs: 120, downloadKiBps: 240, ...metrics}));
      await expect(page.getByText('There was an issue loading this page')).toHaveCount(0);
      expect(attempted, route).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    }
    await page.unroute(fullGraph);
    await cdp.detach();
  } finally {
    await context.close();
  }
});

test('direct admin entry retains the real permission guard for an ordinary creator', async ({browser}) => {
  test.skip(!isolated, 'Requires disposable belink_test and loopback server');
  const context = await browser.newContext({baseURL});
  const page = await context.newPage();
  try {
    await signIn(page, process.env.LINKET_E2E_CREATOR_EMAIL ?? 'e2e-buyer-creator@example.test',
      process.env.LINKET_E2E_CREATOR_PASSWORD ?? 'E2eBuyerCreator!23');
    await page.goto('/admin/insights');
    await expect(page).toHaveURL(/\/(?:pricing|404|login)(?:[?#]|$)/, {timeout: 30_000});
    await expect(page.getByRole('heading', {name: 'Business overview'})).toHaveCount(0);
    const response = await page.request.get('/api/v1/admin/analytics/commerce');
    expect([401, 403]).toContain(response.status());
  } finally {
    await context.close();
  }
});


test('admin commerce summaries and tables stay usable during a delayed or failed chart module', async ({browser}) => {
  test.skip(!isolated, 'Requires disposable belink_test and loopback server');
  test.setTimeout(120000);
  const password = process.env.LINKET_E2E_REVIEWER_PASSWORD;
  expect(password, 'Temporary isolated reviewer credential').toBeTruthy();
  const chartEntry = manifest()['resources/client/admin/reports/admin-commerce-trend-charts.tsx'];
  expect(chartEntry, 'Actual emitted chart module').toBeTruthy();
  const chartAsset = '**/build/' + chartEntry.file;
  const context = await browser.newContext({baseURL, viewport: {width:390, height:844}});
  const page = await context.newPage();
  let release!: () => void;
  const hold = new Promise<void>(resolve => {release = resolve;});
  let requested = false;
  try {
    await signIn(page, process.env.LINKET_E2E_REVIEWER_EMAIL ?? 'e2e-product-reviewer@example.test', password!);
    // Preserve the real authorized API response; supply deterministic graph
    // rows in the isolated fixture so both chart components must load.
    await page.route('**/api/v1/admin/analytics/commerce?*', async route => {
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      const json = await response.json();
      json.data.trend = [{date:'2026-12-30', gross_sales_cents:10000, refunds_cents:0, net_sales_cents:10000, paid_orders:1}];
      json.data.creator_trend = [{date:'2026-12-30', new_creators:1}];
      await route.fulfill({response, json});
    });
    await page.route(chartAsset, async route => {
      requested = true;
      await hold;
      await route.continue();
    });
    await page.goto('/admin/insights', {waitUntil:'commit'});
    await expect(page.getByRole('heading', {name:'Business overview', exact:true})).toBeVisible();
    await expect(page.getByText('Net sales', {exact:true}).first()).toBeVisible();
    await expect(page.getByText('Recent sales', {exact:true})).toBeVisible();
    await expect(page.getByText('Loading chart…')).toHaveCount(2);
    await expect.poll(() => requested).toBe(true);
    expect(await page.locator('.recharts-surface').count()).toBe(0);
    console.log('ADMIN_CHART_ISOLATION', JSON.stringify({reportReadyBeforeChart:true}));
    release();
    await expect(page.locator('.recharts-surface').first()).toBeVisible({timeout:30000});
    await page.unroute(chartAsset);
    // A new document has an independent module map; intentionally deny the
    // chart module while still fetching authorized report data.
    let denied = false;
    await page.route(chartAsset, route => {
      denied = true;
      return route.abort();
    });
    await page.reload({waitUntil:'commit'});
    await expect(page.getByRole('heading', {name:'Business overview', exact:true})).toBeVisible();
    await expect.poll(() => denied).toBe(true);
    // The alert includes both the message and its Reload page action.
    const chartAlerts = page.getByRole('alert').filter({hasText:'Unable to load chart'});
    await expect(chartAlerts).toHaveCount(2);
    await expect(chartAlerts.getByRole('button', {name:'Reload page', exact:true})).toHaveCount(2);
    await expect(page.getByText('Recent sales', {exact:true})).toBeVisible();
    await expect(page.getByText('There was an issue loading this page')).toHaveCount(0);
    console.log('ADMIN_CHART_FAILURE', JSON.stringify({reportStillUsable:true, failureLocal:true}));
  } finally {
    release();
    await context.close();
  }
});


test('mobile dashboard to Admin Insights recovers one failed admin layout import', async ({browser}) => {
  test.skip(!isolated, 'Requires disposable belink_test and loopback server');
  test.setTimeout(120_000);
  const password = process.env.LINKET_E2E_REVIEWER_PASSWORD;
  expect(password, 'Temporary isolated reviewer credential').toBeTruthy();
  const context = await browser.newContext({baseURL, viewport: {width: 390, height: 844}});
  const page = await context.newPage();
  try {
    await signIn(page, process.env.LINKET_E2E_REVIEWER_EMAIL ?? 'e2e-product-reviewer@example.test', password!);
    await page.goto('/dashboard');
    await expect(page.getByRole('region', {name: 'Sales summary'})).toBeVisible({timeout: 30_000});

    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', {cacheDisabled: true});
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 120, downloadThroughput: 240 * 1024,
      uploadThroughput: 90 * 1024,
    });

    // Reproduce the exact Sentry module failure on the real account menu
    // journey. A subsequent document may fetch the same hashed asset normally.
    let layoutRequests = 0;
    let documentLoads = 0;
    page.on('request', request => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame() &&
          new URL(request.url()).pathname === '/admin/insights') {
        documentLoads++;
      }
    });
    const layoutEntry = manifest()['common/foundation/resources/client/admin/admin-layout.tsx'];
    expect(layoutEntry, 'Actual emitted admin layout module').toBeTruthy();
    await page.route('**/build/' + layoutEntry.file, async route => {
      layoutRequests++;
      if (layoutRequests === 1) {
        await route.abort('failed');
      } else {
        await route.continue();
      }
    });

    await page.getByRole('button', {name: 'Account', exact: true}).click();
    await page.getByRole('menuitem', {name: 'Admin area', exact: true}).click();
    await expect(page).toHaveURL(/\/admin\/insights$/, {timeout: 30_000});
    await expect(page.getByRole('heading', {name: 'Business overview', exact: true})).toBeVisible({timeout: 45_000});
    expect(layoutRequests).toBeGreaterThanOrEqual(2);
    expect(documentLoads).toBe(1);
    await expect(page.getByText('There was an issue loading this page')).toHaveCount(0);
    console.log('ADMIN_LAYOUT_TRANSIENT_RECOVERY', JSON.stringify({layoutRequests, documentLoads}));
    await cdp.detach();
  } finally {
    await context.close();
  }
});
