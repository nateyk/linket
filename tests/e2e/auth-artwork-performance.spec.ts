import {expect, test, type Page} from '@playwright/test';


const isolatedAuthPerf =
  process.env.LINKET_ISOLATED_E2E === '1' &&
  process.env.APP_ENV === 'testing' &&
  process.env.DB_DATABASE === 'belink_test' &&
  process.env.E2E_BASE_URL === 'http://127.0.0.1:8081';

type BuildChunk = {file: string; imports?: string[]};

async function authBuildManifest(): Promise<Record<string, BuildChunk>> {
  const {readFileSync} = await import('node:fs');
  return JSON.parse(readFileSync('public/build/manifest.json', 'utf8'));
}

const artworkEntry = 'common/foundation/resources/client/auth/ui/auth-layout/auth-starfield.tsx';

async function authJsClosure(manifest: Record<string, BuildChunk>, keys: string[]) {
  const {readFileSync} = await import('node:fs');
  const {gzipSync} = await import('node:zlib');
  const visited = new Set<string>();
  const files = new Set<string>();
  function visit(key: string) {
    if (visited.has(key)) return;
    visited.add(key);
    const chunk = manifest[key];
    if (!chunk) throw new Error('Missing build manifest entry ' + key);
    if (chunk.file.endsWith('.js')) files.add(chunk.file);
    chunk.imports?.forEach(visit);
  }
  keys.forEach(visit);
  return {
    count: files.size,
    gzipBytes: [...files].reduce((sum, file) => sum + gzipSync(readFileSync('public/build/' + file)).length, 0),
    files: [...files],
  };
}

test('mobile auth static build graph excludes the optional desktop artwork', async () => {
  test.skip(!isolatedAuthPerf, 'Requires isolated production Vite build');
  const manifest = await authBuildManifest();
  for (const route of ['app-register-page.tsx', 'app-login-page.tsx']) {
    const entries = [
      'resources/client/main.tsx',
      'resources/client/guest-auth-app.tsx',
      'resources/client/auth/' + route,
    ];
    const initial = await authJsClosure(manifest, entries);
    const withArtwork = await authJsClosure(manifest, [...entries, artworkEntry]);
    expect(initial.files).not.toContain(manifest[artworkEntry].file);
    expect(initial.gzipBytes).toBeLessThan(withArtwork.gzipBytes);
    console.log('AUTH_ARTWORK_BUILD', JSON.stringify({
      route,
      mobileChunks: initial.count,
      mobileGzipBytes: initial.gzipBytes,
      withArtworkChunks: withArtwork.count,
      withArtworkGzipBytes: withArtwork.gzipBytes,
    }));
  }
});

async function authFormReady(page: Page, route: '/register' | '/login') {
  const signup = route === '/register';
  await page.goto(route, {waitUntil: 'commit'});
  await expect(page.getByRole('heading', {
    name: signup ? 'Create a new account' : 'Login to your account',
  })).toBeVisible({timeout: 25000});
  await expect(page.getByLabel('Email Address')).toBeEditable();
  await expect(page.getByLabel('Password', {exact: true})).toBeEditable();
  if (signup) {
    await expect(page.getByLabel('Confirm password', {exact: true})).toBeEditable();
    await expect(page.getByRole('checkbox', {name: /I agree to the Terms of Service/})).toBeVisible();
  }
  await expect(page.getByRole('button', {name: signup ? 'Create account' : 'Login', exact: true})).toBeVisible();
  const metrics = await page.evaluate(() => ({
    readyMs: Math.round(performance.now()),
    jsRequests: (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
      .filter(entry => /\.js(?:\?|$)/.test(entry.name)).length,
    localJsEncodedBytes: (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
      .filter(entry => entry.name.startsWith(location.origin + '/build/') && /\.js(?:\?|$)/.test(entry.name))
      .reduce((sum, entry) => sum + entry.encodedBodySize, 0),
  }));
  console.log('AUTH_ARTWORK_BROWSER', JSON.stringify({route, width: 390, latencyMs: 120, downloadKiBps: 240, ...metrics}));
}

test('cold mobile signup and login stay usable without downloading desktop artwork', async ({page}) => {
  test.skip(!isolatedAuthPerf, 'Requires isolated production browser build');
  test.setTimeout(90000);
  await page.setViewportSize({width: 390, height: 844});
  const manifest = await authBuildManifest();
  const artwork = '/build/' + manifest[artworkEntry].file;
  const attempted: string[] = [];
  await page.route(url => url.pathname === artwork, route => {
    attempted.push(route.request().url());
    return route.abort();
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', {cacheDisabled: true});
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 120, downloadThroughput: 240 * 1024,
    uploadThroughput: 90 * 1024,
  });
  cdp.on('Network.requestWillBeSent', event => {
    if (new URL(event.request.url).pathname === artwork) attempted.push(event.request.url);
  });
  try {
    for (const route of ['/register', '/login'] as const) {
      await authFormReady(page, route);
      await expect(page.locator('[data-slot="starfield"]')).toHaveAttribute('data-state', 'dormant');
      await expect(page.locator('[data-slot="starfield"] canvas')).toHaveCount(0);
      expect(attempted, route + ' must not even preload desktop artwork').toEqual([]);
    }
  } finally {
    await cdp.detach();
  }
});

test('failed desktop decoration module retains the static theme fallback and registration form', async ({page}) => {
  test.skip(!isolatedAuthPerf, 'Requires isolated production browser build');
  await page.setViewportSize({width: 1440, height: 900});
  await page.context().addCookies([
    {name: 'be-color-scheme', value: 'dark', url: 'http://127.0.0.1:8081'},
  ]);
  const manifest = await authBuildManifest();
  const artwork = '/build/' + manifest[artworkEntry].file;
  await page.route(url => url.pathname === artwork, route => route.abort());
  await page.goto('/register', {waitUntil: 'commit'});
  await expect(page.getByRole('heading', {name: 'Create a new account'})).toBeVisible();
  await expect(page.getByLabel('Email Address')).toBeEditable();
  await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  await expect(page.locator('[data-slot="starfield"]')).toHaveAttribute('data-state', 'unsupported');
  await expect(page.locator('[data-slot="background-canvas-fallback"]')).toBeVisible();
  await expect(page.getByRole('button', {name: 'Create account', exact: true})).toBeVisible();
  await expect(page.getByText('There was an issue loading this page')).toHaveCount(0);
});

for (const name of ['register', 'login'] as const) {
  test(`cold mobile ${name} starts its form before the guest shell completes`, async ({page}) => {
    test.skip(!isolatedAuthPerf, 'Requires isolated production browser build');
    test.setTimeout(90_000);
    await page.setViewportSize({width: 390, height: 844});
    const manifest = await authBuildManifest();
    const shell = '/build/' + manifest['resources/client/guest-auth-app.tsx'].file;
    const selected = '/build/' + manifest['resources/client/auth/app-' + name + '-page.tsx'].file;
    const other = '/build/' + manifest['resources/client/auth/app-' + (name === 'login' ? 'register' : 'login') + '-page.tsx'].file;
    const full = '/build/' + manifest['resources/client/full-application.tsx'].file;
    const artwork = '/build/' + manifest[artworkEntry].file;
    const requests: string[] = [];
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', {cacheDisabled: true});
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 120, downloadThroughput: 240 * 1024,
      uploadThroughput: 90 * 1024,
    });
    let releaseShell!: () => void;
    const shellGate = new Promise<void>(resolve => { releaseShell = resolve; });
    let shellBlocked = false;
    await page.route(url => url.pathname === shell, async route => {
      shellBlocked = true;
      await shellGate;
      await route.continue();
    });
    try {
      const rendererRequest = page.waitForRequest(url => new URL(url.url()).pathname === selected, {timeout: 20000});
      const started = Date.now();
      await page.goto('/' + name, {waitUntil: 'commit'});
      await rendererRequest;
      await expect.poll(() => shellBlocked, {timeout: 20000}).toBe(true);
      console.log('AUTH_PARALLEL_ENTRY', JSON.stringify({name, rendererRequestedMs: Date.now() - started}));
      releaseShell();
      await expect(page.getByRole('heading', {
        name: name === 'register' ? 'Create a new account' : 'Login to your account',
      })).toBeVisible({timeout: 30000});
      await expect(page.getByLabel('Email Address')).toBeEditable();
      await expect(page.getByLabel('Password', {exact: true})).toBeEditable();
      expect(requests).not.toContain(other);
      expect(requests).not.toContain(full);
      expect(requests).not.toContain(artwork);
    } finally {
      releaseShell();
      await page.unroute(url => url.pathname === shell);
      await cdp.detach();
    }
  });
}
