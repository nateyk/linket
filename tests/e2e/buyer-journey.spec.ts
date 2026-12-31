import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {expect, test} from '@playwright/test';
import {observeColdPublicBuyer} from './fixtures/cold-public-buyer';

type BuyerFixture = {
  database: string;
  store_slug: string;
  product_id: number;
  product_url: string;
  product_title: string;
  buyer_email: string;
  buyer_name: string;
};

function loadFixture(): BuyerFixture {
  const fixturePath = path.resolve('storage/app/e2e/buyer-fixture.json');
  expect(fs.existsSync(fixturePath), 'buyer fixture missing — run linket:prepare-buyer-e2e').toBeTruthy();
  const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8')) as BuyerFixture;
  expect(fixture.database.toLowerCase()).toContain('test');
  return fixture;
}

function readRecoveryCode(email: string): string {
  const codePath = path.resolve('storage/app/e2e/last-recovery-code.json');
  expect(fs.existsSync(codePath)).toBeTruthy();
  const payload = JSON.parse(fs.readFileSync(codePath, 'utf8')) as {email: string; code: string};
  expect(payload.email).toBe(email);
  expect(payload.code).toMatch(/^\d{6}$/);
  return payload.code;
}

test.describe('isolated buyer journey', () => {
  test.skip(process.env.LINKET_ISOLATED_E2E !== '1', 'Requires LINKET_ISOLATED_E2E=1 against disposable db_test + mocked Chapa');

  // CrawlerDetect treats Playwright's default HeadlessChrome UA as a bot and
  // returns the SEO prerender stub (no Buy button). Use a normal Chrome UA.
  test.use({
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });

  test.beforeEach(async ({page}) => {
    // Only the synthetic HTTPS provider page is intercepted. Checkout POST,
    // return page, settlement verification and recovery use real Laravel.
    await page.route('https://chapa-browser-fixture.invalid/checkout/**', async route => {
      const hosted = new URL(route.request().url());
      const returnUrl = new URL(hosted.searchParams.get('return_url') ?? '');
      expect(returnUrl.origin).toBe('http://127.0.0.1:8081');
      const reference = decodeURIComponent(hosted.pathname.split('/').at(-1) ?? '');
      expect(returnUrl.pathname).toBe('/storefront/chapa/return/' + reference);
      await route.fulfill({status: 302, headers: {location: returnUrl.href}});
    });
  });

  test('cold mobile product checkout paints without the full app or unrelated detail routes', async ({page}) => {
    test.setTimeout(90_000);
    const fixture = loadFixture();
    await page.setViewportSize({width: 390, height: 844});
    const productLoad = await observeColdPublicBuyer(page, /\/build\/assets\/(?:full-application|app-router|linkeable-renderer|public-storefront-entry-page|public-service-entry-page)-[^/]+\.js$/);
    try {
      await page.goto(fixture.product_url, {waitUntil: 'commit'});
      await expect(page.getByRole('heading', {name: fixture.product_title, level: 1})).toBeVisible({timeout: 15000});
      await page.getByRole('button', {name: /Buy now/i}).first().click();
      await expect(page.getByLabel(/^Name$/i)).toBeVisible();
      await expect(page.getByLabel(/^Email$/i)).toBeVisible();
      productLoad.assertNoUnrelatedRequests();
    } finally {
      await productLoad.dispose();
    }
  });

  test('mobile 390px checkout states and unpaid/rejected stay locked', async ({page}) => {
    test.setTimeout(90_000);
    const fixture = loadFixture();
    await page.setViewportSize({width: 390, height: 844});
    await page.goto(fixture.product_url);
    await expect(page.getByRole('heading', {name: fixture.product_title})).toBeVisible({timeout: 30000});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

    await page.getByRole('button', {name: /Buy now/i}).first().click();
    const buyerEmail = `e2e-reject-${randomUUID().slice(0, 8)}@example.test`;
    await page.getByLabel(/^Name$/i).fill(fixture.buyer_name);
    await page.getByLabel(/^Email$/i).fill(buyerEmail);
    const checkoutRequest = page.waitForRequest(request =>
      request.url().includes('/digital-products/') && request.url().endsWith('/checkout') && request.method() === 'POST',
    );
    const buyerForm = page.locator('#digital-product-buyer-details');
    if (await buyerForm.count()) {
      await buyerForm.evaluate((form: HTMLFormElement) => form.requestSubmit());
    } else {
      await page.getByRole('button', {name: /Continue|Start payment|Pay/i}).first().click();
    }
    await expect(page).toHaveURL(/\/orders\/[^/]+\/success\?tx_ref=/, {timeout: 30000});
    await expect(page.getByRole('heading', {name: /Awaiting payment confirmation/i})).toBeVisible();
    await expect(page.getByRole('dialog', {name: 'Payment successful!'})).toHaveCount(0);
    await expect(page.getByLabel(/Transaction reference/i)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    // The browser navigates immediately after checkout. Use the request URL
    // and actual return path, not a discarded response body from Chromium.
    const checkout = await checkoutRequest;
    const returnUrl = new URL(page.url());
    const orderId = returnUrl.pathname.match(/\/orders\/([^/]+)\/success$/)?.[1];
    expect(orderId).toBeTruthy();
    const statusUrl = new URL(checkout.url().replace(/\/checkout$/, '/orders/' + orderId));
    statusUrl.searchParams.set('tx_ref', returnUrl.searchParams.get('tx_ref')!);
    const headers = {Accept: 'application/json', Referer: page.url()};
    const unpaid = await page.request.get(statusUrl.toString(), {headers});
    expect(unpaid.status()).toBe(200);
    expect((await unpaid.json()).data.downloads).toEqual([]);
    statusUrl.searchParams.set('tx_ref', 'wrong-reference');
    expect((await page.request.get(statusUrl.toString(), {headers})).status()).toBe(403);
    await expect(page.getByRole('link', {name: /Download e2e-guide\.pdf/i})).toHaveCount(0);

    await expect(page.getByRole('link', {name: 'Continue payment'})).toBeVisible();
    await page.getByRole('button', {name: 'Cancel checkout'}).click();
    await expect(page.getByRole('heading', {name: 'Checkout cancelled'})).toBeVisible();
    await page.getByRole('link', {name: 'Try checkout again'}).click();
    await expect(page.getByRole('button', {name: /Buy now/i}).first()).toBeVisible();
  });

  test('storefront → checkout → verified payment → download → recovery → re-download', async ({page}) => {
    test.setTimeout(180_000);
    const fixture = loadFixture();
    const buyerEmail = `e2e-${randomUUID().slice(0, 8)}@example.test`;

    await page.setViewportSize({width: 1280, height: 900});
    await page.goto(fixture.product_url);
    await expect(page.getByRole('heading', {name: fixture.product_title})).toBeVisible({timeout: 30000});
    await page.getByRole('button', {name: /Buy now/i}).first().click();
    await page.getByLabel(/^Name$/i).fill(fixture.buyer_name);
    await page.getByLabel(/^Email$/i).fill(buyerEmail);
    await page
      .locator('#digital-product-buyer-details')
      .evaluate((form: HTMLFormElement) => form.requestSubmit());

    await expect(page).toHaveURL(/\/orders\/[^/]+\/success\?tx_ref=/, {timeout: 30000});
    const confirmation = page.getByRole('dialog', {name: 'Payment successful!'});
    await expect(confirmation).toBeVisible({timeout: 30000});
    await expect(confirmation.getByText(fixture.product_title, {exact: true})).toBeVisible();
    await expect(confirmation.getByText('Total paid', {exact: true})).toBeVisible();
    await expect(confirmation.getByRole('link', {name: 'Open Purchases'})).toHaveAttribute(
      'href',
      '/account/purchases?section=orders',
    );

    await page.keyboard.press('Escape');
    await expect(confirmation).toBeHidden();
    const reopen = page.getByRole('button', {name: 'View confirmation'});
    await expect(reopen).toBeFocused();
    await reopen.click();
    await expect(confirmation).toBeVisible();

    const fileLink = confirmation.getByRole('link', {name: /Download e2e-guide\.pdf/i});
    await expect(fileLink).toBeVisible({timeout: 15000});
    const downloadPromise = page.waitForEvent('download', {timeout: 30000});
    await fileLink.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.pdf$/i);

    await page.goto('/account/purchases?section=orders');
    await expect(page).toHaveURL(/\/login\?return_to=/);
    expect(new URL(page.url()).searchParams.get('return_to')).toBe('/account/purchases?section=orders');
    await page.goto('/myportal?recovery=1');
    await expect(page).toHaveURL(/\/myportal\?recovery=1/);
    await expect(page.locator('#purchase-recovery-email')).toBeVisible({timeout: 15000});
    await page.locator('#purchase-recovery-email').fill(buyerEmail);
    await page.getByRole('button', {name: /Email me a sign-in code/i}).click();
    await expect(page.getByRole('heading', {name: /Check your inbox/i})).toBeVisible({timeout: 30000});
    await expect(page.locator('#purchase-code')).toBeVisible();
    await expect(page.getByTestId('purchase-otp-slot')).toHaveCount(6);
    await expect(page.getByRole('button', {name: /Verify code/i})).toBeDisabled();
    await expect(page.getByText(/Resend code in/i)).toBeVisible();

    const code = await test.step('read mocked recovery code', async () => {
      for (let attempt = 0; attempt < 20; attempt++) {
        try {
          return readRecoveryCode(buyerEmail.toLowerCase());
        } catch {
          await page.waitForTimeout(250);
        }
      }
      return readRecoveryCode(buyerEmail.toLowerCase());
    });

    await page.locator('#purchase-code').fill(code);
    await expect(page.getByRole('button', {name: /Verify code/i})).toBeEnabled();
    await expect(page.getByTestId('purchase-otp-slot').first()).toHaveText(code[0]);
    await page.getByRole('button', {name: /Verify code/i}).click();
    await expect(page).toHaveURL(/\/myportal/, {timeout: 15000});
    await expect(
      page.getByRole('heading', {name: fixture.product_title}).or(
        page.getByRole('table').getByText(fixture.product_title),
      ),
    ).toBeVisible({timeout: 15000});

    // Avoid matching the sidebar "Downloads" nav button; file actions are "Download <name>".
    const fileDownload = page.getByRole('button', {name: /Download e2e-guide\.pdf/i});
    if (!(await fileDownload.count())) {
      await page
        .getByRole('navigation', {name: 'Main navigation', exact: true})
        .getByRole('button', {name: 'Downloads', exact: true})
        .click();
      await expect(fileDownload).toBeVisible({timeout: 15000});
    }

    // Portal downloads POST for a signed URL then navigate (may not fire Playwright "download").
    const [downloadApi] = await Promise.all([
      page.waitForResponse(
        response =>
          response.url().includes('/my-portal/purchases/') &&
          response.url().includes('/downloads/') &&
          response.request().method() === 'POST' &&
          response.ok(),
        {timeout: 30000},
      ),
      fileDownload.click(),
    ]);
    const payload = (await downloadApi.json()) as {url?: string};
    expect(payload.url).toBeTruthy();
    const fileResponse = await page.request.get(payload.url!);
    expect(fileResponse.ok()).toBeTruthy();
    expect(fileResponse.headers()['content-type'] ?? '').toMatch(/pdf|octet-stream/i);

    await page.getByRole('button', {name: /^Orders$/i}).click();
    await page.setViewportSize({width: 390, height: 844});
    const orders = page.getByRole('table', {name: 'Order history'});
    const order = orders.getByRole('row').filter({hasText: fixture.product_title});
    await expect(order.getByRole('rowheader')).toBeVisible({timeout: 15000});
    expect(await orders.evaluate(table => table.scrollWidth <= table.clientWidth)).toBe(true);
    await order.getByRole('button', {name: `Order actions for ${fixture.product_title}`}).click();
    await page.getByRole('menuitem', {name: 'Report', exact: true}).click();
    await expect(page.getByRole('heading', {name: /Report a payment problem/i})).toBeVisible({
      timeout: 15000,
    });
    await page.getByRole('combobox').selectOption('missing_file');
    await page.getByRole('textbox', {name: /Details/i}).fill(
      'Isolated E2E dispute: file download needs support review.',
    );
    const disputeResponsePromise = page.waitForResponse(
      response =>
        response.url().includes('/my-portal/purchases/') &&
        response.url().includes('/disputes') &&
        response.request().method() === 'POST',
      {timeout: 30000},
    );
    await page.getByRole('button', {name: /Submit request/i}).click();
    const disputeResponse = await disputeResponsePromise;
    expect([200, 201]).toContain(disputeResponse.status());
    const disputeBody = (await disputeResponse.json()) as {
      dispute?: {id?: string; lifecycle_status?: string};
    };
    expect(disputeBody.dispute?.id).toBeTruthy();
    expect(disputeBody.dispute?.lifecycle_status ?? 'open').toMatch(/open/i);
    await expect(page.getByText(/Support request submitted/i)).toBeVisible({
      timeout: 15000,
    });
  });
});
