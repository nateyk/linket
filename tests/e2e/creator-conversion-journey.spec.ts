import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import {expect as baseExpect, test, type Page} from '@playwright/test';

const expect = baseExpect.configure({timeout: 45000});

// Use the normal browser shell rather than a headless crawler prerender.
test.use({userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36'});

async function recordAnalyticsEvents(page: Page, events: string[]) {
  page.on('pageerror', error => console.error('Browser error:', error.message));
  page.on('requestfailed', request => {
    if (new URL(request.url()).origin === origin) console.error('Request failed:', new URL(request.url()).pathname, request.failure()?.errorText);
  });
  await page.exposeFunction('__recordCreatorEvent', (name: string) => { events.push(name); });
  await page.addInitScript(() => {
    const w = window as any;
    const layer: unknown[] = [];
    const push = layer.push.bind(layer);
    layer.push = (...entries: any[]) => {
      for (const entry of entries) {
        if (entry[0] === 'event') void w.__recordCreatorEvent(entry[1]);
        if (entry[0] === 'get' && typeof entry[3] === 'function') entry[3]('12345.67890');
      }
      return push(...entries);
    };
    w.dataLayer = layer;
  });
}

async function configureAnalytics(page: Page, origin: string) {
  // Exercise the real consent and event handlers with a synthetic measurement ID.
  // External requests are blocked, including the analytics loader.
  const scripts = ['creator-analytics-state.js', 'creator-analytics.js']
    .map(file => readFileSync(`public/js/${file}`, 'utf8')).join('\n');
  await page.route('**/*', async route => {
    const request = route.request();
    if (new URL(request.url()).origin !== origin) return route.abort();
    if (request.resourceType() !== 'document') return route.continue();
    const response = await route.fetch({maxRedirects: 0});
    const html = (await response.text())
      .replace(/<meta[^>]*id="creator-analytics-config"[^>]*>/g, '')
      .replace(/<script[^>]*src="[^"]*creator-analytics[^>]*><\/script>/g, '')
      .replace('</head>', `<meta id="creator-analytics-config" data-keep="true" data-measurement-id="G-TEST123" data-consent-url="/api/v1/creator-conversion/consent" data-authenticated="false"><script>${scripts}</script></head>`);
    return route.fulfill({response, body: html});
  });
  await page.context().addCookies([{name: 'linket_analytics_consent', value: 'granted', url: origin}]);
}

test('consented creator journey records public and onboarding events', async ({page, baseURL}) => {
  test.setTimeout(300000);
  page.setDefaultTimeout(45000);
  // Requires a disposable server/database with a synthetic analytics ID, local
  // upload backend and the standard Users role. Never enable against a live site.
  test.skip(process.env.LINKET_ISOLATED_E2E !== '1', 'Requires an isolated test server and database');
  const origin = new URL(baseURL!).origin;
  expect(['localhost', '127.0.0.1']).toContain(new URL(origin).hostname);
  const events: string[] = [];
  await recordAnalyticsEvents(page, events);
  await configureAnalytics(page, origin);
  await page.goto('/');
  await page.locator('a[data-creator-cta="home"]').first().click();
  await expect(page.locator('#register-email')).toBeVisible();
  await page.locator('#register-email').fill(`conversion-${randomUUID()}@example.test`);
  await page.locator('#register-password').fill('JourneyPassword123!');
  await page.locator('#register-password-confirmation').fill('JourneyPassword123!');
  await page.getByRole('checkbox', {name: /agree to the Terms of Service/i}).check();
  await page.getByRole('button', {name: 'Create account'}).click();
  await expect(page.getByRole('heading', {name: 'Get your storefront ready to sell'})).toBeVisible();
  await expect(page.locator('#creator-analytics-config')).toHaveAttribute('data-authenticated', 'true');
  const granted = await page.evaluate(() => (window as any).linketCreatorAnalytics.setConsent('granted'));
  expect(granted).toBe(true);
  expect((await page.context().cookies()).some(cookie => cookie.name === 'creator_conversion_grant' && cookie.httpOnly)).toBe(true);
  await page.getByRole('link', {name: 'Add product'}).click();
  await page.getByRole('radio', {name: /digital product/i}).click();
  await page.getByRole('button', {name: 'Continue'}).click();
  await page.getByPlaceholder('My digital guide').fill('Synthetic conversion guide');
  await page.getByRole('radio', {name: /free access/i}).click();
  await page.locator('input[type=file][accept*=".txt"]').setInputFiles({
    name: 'guide.txt', mimeType: 'text/plain', buffer: Buffer.from('Synthetic guide'),
  });
  await expect(page.getByText('guide.txt uploaded')).toBeVisible({timeout: 30000});
  const submitted = page.waitForResponse(response => /\/api\/v1\/items\/\d+\/submit$/.test(response.url()));
  await page.getByRole('button', {name: 'Submit for review'}).click();
  expect((await submitted).ok()).toBe(true);
  await expect.poll(() => events.filter(name => name === 'creator_cta_click').length).toBe(1);
  await expect.poll(() => events.filter(name => name === 'registration_started').length).toBe(1);
  await expect.poll(() => events.filter(name => name === 'registration_completed').length).toBe(1);
  await expect.poll(() => events.filter(name => name === 'storefront_created').length).toBe(1);
  const denied = await page.evaluate(async () => {
    const analytics = (window as any).linketCreatorAnalytics;
    await analytics.setConsent('denied');
    return analytics.track('registration_completed');
  });
  expect(denied).toBe(false);
});
