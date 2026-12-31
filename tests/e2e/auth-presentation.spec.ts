import {expect, test, type Page} from '@playwright/test';

async function instrumentCanvas(page: Page) {
  await page.addInitScript(() => {
    let contexts = 0;
    let draws = 0;
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      type: string,
      ...args: unknown[]
    ) {
      if (type === 'webgl2') contexts++;
      return Reflect.apply(getContext, this, [type, ...args]);
    } as typeof getContext;
    const drawArrays = WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      draws++;
      return Reflect.apply(drawArrays, this, args);
    };
    Object.defineProperty(window, '__authCanvasCounts', {
      get: () => ({contexts, draws}),
    });
  });
  return () =>
    page.evaluate(
      () =>
        (
          window as typeof window & {
            __authCanvasCounts: {contexts: number; draws: number};
          }
        ).__authCanvasCounts,
    );
}

test('login artwork stays dormant on mobile, then settles and respects reduced motion on desktop', async ({
  page,
}) => {
  const counts = await instrumentCanvas(page);
  const artwork = page.locator('[data-slot="starfield"]');
  const copy = page.locator('[data-slot="auth-panel-copy"]');

  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/login');
  await expect(
    page.getByRole('heading', {name: 'Login to your account'}),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {name: 'Login', exact: true}),
  ).toBeVisible();
  await expect(artwork).toHaveAttribute('data-state', 'dormant');
  expect(await counts()).toEqual({contexts: 0, draws: 0});
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);

  await page.setViewportSize({width: 1440, height: 900});
  await expect(copy).toBeVisible();
  await expect(copy.locator(':scope > :first-child')).toHaveJSProperty(
    'tagName',
    'H2',
  );
  await expect(artwork).toHaveAttribute('data-state', /^(live|unsupported)$/);
  expect((await counts()).contexts).toBe(1);
  if ((await artwork.getAttribute('data-state')) === 'live') {
    await expect(artwork).toHaveAttribute('data-motion', 'idle', {
      timeout: 10000,
    });
    const settled = await counts();
    await page.waitForTimeout(250); // Verify an idle interval, not an arbitrary load delay.
    expect((await counts()).draws).toBe(settled.draws);
    const box = await artwork.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(
      box!.x + box!.width * 0.82,
      box!.y + box!.height * 0.2,
    );
    await expect(artwork).toHaveAttribute('data-motion', 'active');
    await expect
      .poll(async () => (await counts()).draws)
      .toBeGreaterThan(settled.draws);
    await page.emulateMedia({reducedMotion: 'reduce'});
    await expect(artwork).toHaveAttribute('data-state', 'still');
    await expect(artwork).toHaveAttribute('data-motion', 'idle');
  }
  await expect(page.getByLabel('Email Address')).toBeVisible();
  await expect(page.getByLabel('Password', {exact: true})).toBeVisible();
});

test('mobile guest auth and creator dashboard work while the full route graph is blocked', async ({page}) => {
  test.skip(process.env.LINKET_ISOLATED_E2E !== '1', 'Requires isolated synthetic creator');
  test.setTimeout(90000);
  await page.setViewportSize({width: 390, height: 844});
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 120, downloadThroughput: 240 * 1024,
    uploadThroughput: 90 * 1024,
  });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const deferredRequests: string[] = [];
  const deferredInitiators: {asset: string; type: string}[] = [];
  cdp.on('Network.requestWillBeSent', event => {
    if (/\/build\/assets\/(?:full-application|app-router)-[^/]+\.js/.test(event.request.url)) {
      deferredInitiators.push({asset: new URL(event.request.url).pathname, type: event.initiator.type});
    }
  });
  await page.route(/\/build\/assets\/(?:full-application|app-router)-[^/]+\.js(?:\?.*)?$/, async route => {
    deferredRequests.push(route.request().url());
    await gate;
    await route.continue();
  });

  try {
    await page.goto('/login', {waitUntil: 'commit'});
    await expect(page.getByRole('heading', {name: 'Login to your account'})).toBeVisible({timeout: 15000});
    await expect(page.getByRole('button', {name: 'Login', exact: true})).toBeEnabled();
    // The app must not preload even a speculative request for the full graph.
    // Otherwise it competes for constrained mobile bandwidth.
    expect(deferredRequests, JSON.stringify(deferredInitiators)).toEqual([]);

    await page.getByRole('link', {name: 'Forgot password?'}).click();
    await expect(page.getByRole('button', {name: 'Continue', exact: true})).toBeVisible({timeout: 15000});
    await page.goBack({waitUntil: 'commit'});
    await expect(page.getByRole('heading', {name: 'Login to your account'})).toBeVisible();
    await page.getByRole('link', {name: 'Sign up', exact: true}).click();
    await expect(page.getByRole('heading', {name: 'Create a new account'})).toBeVisible({timeout: 15000});
    await page.goBack({waitUntil: 'commit'});
    await expect(page.getByRole('heading', {name: 'Login to your account'})).toBeVisible();
    expect(deferredRequests, JSON.stringify(deferredInitiators)).toEqual([]);

    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
    });
    await page.evaluate(() => { document.documentElement.dataset.authEntryTest = 'same-document'; });
    await page.getByLabel('Email Address').fill(process.env.LINKET_E2E_CREATOR_EMAIL!);
    await page.getByLabel('Password', {exact: true}).fill(process.env.LINKET_E2E_CREATOR_PASSWORD!);
    const loginResponse = page.waitForResponse(response =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname.endsWith('/auth/login'),
    );
    await page.getByRole('button', {name: 'Login', exact: true}).click();
    expect((await loginResponse).ok()).toBe(true);
    await expect(page).toHaveURL(/\/dashboard(?:\/|$)/, {timeout: 30000});
    await expect(page.getByRole('link', {name: 'Overview', exact: true}).first()).toBeAttached({timeout: 30000});
    await expect(page.getByRole('region', {name: 'Sales summary'})).toBeVisible({timeout: 30000});
    // Post-login creator routes must also be independent of admin and support.
    expect(deferredRequests, JSON.stringify(deferredInitiators)).toEqual([]);
    await expect(page.locator('html')).toHaveAttribute('data-auth-entry-test', 'same-document');

    await page.getByRole('button', {name: 'Account', exact: true}).click();
    await page.getByRole('menuitem', {name: 'Purchases', exact: true}).click();
    await expect.poll(() => deferredRequests.some(url => url.includes('app-router-'))).toBe(true);
    release();
    await expect(page).toHaveURL(/\/account\/purchases(?:\?|$)/, {timeout: 30000});
    await expect(page.getByText('Recover purchases made with another email', {exact: true})).toBeVisible({timeout: 30000});
    await expect(page.locator('html')).toHaveAttribute('data-auth-entry-test', 'same-document');
    await page.goBack();
    await expect(page).toHaveURL(/\/dashboard(?:\/|$)/);
    await expect(page.getByRole('region', {name: 'Sales summary'})).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-auth-entry-test', 'same-document');
  } finally {
    release();
    await cdp.detach();
  }
});
