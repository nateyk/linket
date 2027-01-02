import {expect, test, type Page, type Locator} from '@playwright/test';
import {loginAsSeededCreator} from './creator-login-helper';

// Only synthetic provider UI evidence: actual Telegram and payment acceptance
// remains separate and no server feature flag is changed.
async function enableFixture(page: Page) {
  await page.addInitScript(() => {
    if (!location.pathname.startsWith('/dashboard/items/new')) return;
    let bootstrap: unknown;
    Object.defineProperty(window, 'bootstrapData', {
      configurable: true,
      get: () => bootstrap,
      set: (value: unknown) => {
        const source = typeof value === 'string' ? JSON.parse(value) : value;
        bootstrap = {...source, telegram_access_enabled: true, telegram_access_bot_username: 'SyntheticAccessBot'};
      },
    });
  });
}

function providerFixture(path: string) {
  if (path.endsWith('/identity')) return {connected: true};
  if (path.endsWith('/chats')) return {
    chats: [{id: 19, chat_type: 'supergroup', verified_at: '2027-01-01T20:00:00Z', disconnected_at: null}],
  };
  return null;
}

async function interceptFixture(page: Page) {
  let writes = 0;
  await page.route('**/api/v1/telegram-access/**', async route => {
    const request = route.request();
    if (request.method() !== 'GET') {
      writes++;
      await route.abort();
      return;
    }
    const data = providerFixture(new URL(request.url()).pathname);
    if (data === null) await route.abort();
    else await route.fulfill({json: data});
  });
  await page.route('**/api/v1/items**', async route => {
    if (route.request().method() === 'GET') await route.continue();
    else { writes++; await route.abort(); }
  });
  return () => writes;
}

async function configureOffer(page: Page) {
  await page.goto('/dashboard/items/new');
  const type = page.getByRole('radio', {name: /Telegram access/i});
  await expect(type).toBeVisible();
  await type.click();
  await page.getByRole('button', {name: 'Continue'}).click();
  await expect(page).toHaveURL(/\/dashboard\/items\/new\/telegram_access$/);
  await expect(page.getByRole('heading', {name: 'Create Telegram access', level: 1})).toBeVisible();
  const save = page.getByRole('button', {name: 'Save draft'});
  const submit = page.getByRole('button', {name: 'Submit for review'});
  await expect(save).toBeDisabled();
  await expect(submit).toBeDisabled();
  await page.getByLabel(/Product title/).fill('Example private design community');
  await page.getByLabel(/One-time price/).fill('300');
  const chat = page.getByRole('combobox', {name: 'Private group or channel'});
  await expect(chat.getByRole('option', {name: 'Group #19'})).toHaveCount(1);
  await chat.selectOption('19');
  await page.getByRole('combobox', {name: /Access duration/}).selectOption('90');
  await expect(save).toBeEnabled();
  await expect(submit).toBeEnabled();
}

async function verifyMobileActions(page: Page, width: number) {
  for (const name of ['Preview', 'Save draft', 'Submit for review']) {
    const rect = await page.getByRole('button', {name, exact: true}).boundingBox();
    expect(rect).not.toBeNull();
    expect(rect!.height).toBeGreaterThanOrEqual(44);
    expect(rect!.width).toBeGreaterThanOrEqual(44);
    expect(rect!.x + rect!.width).toBeLessThanOrEqual(width + 1);
  }
}

async function verifyPrivatePreview(page: Page, preview: Locator) {
  await preview.press('Enter');
  const dialog = page.getByRole('dialog', {name: 'Customer preview'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('90 days of private Telegram access')).toBeVisible();
  await expect(dialog.getByRole('button', {name: 'Buy now'})).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(preview).toBeFocused();
}

test.describe('Telegram access editor (synthetic provider UI)', () => {
  test.skip(
    process.env.LINKET_ISOLATED_E2E !== '1' ||
      process.env.E2E_BASE_URL !== 'http://127.0.0.1:8081',
    'Requires loopback-only disposable browser QA',
  );
  for (const width of [320, 390, 1440]) {
    test('configure and privately preview access at ' + width + 'px', async ({page}) => {
      await page.setViewportSize({width, height: 900});
      await loginAsSeededCreator(page);
      await enableFixture(page);
      const writes = await interceptFixture(page);
      await configureOffer(page);
      if (width < 640) await verifyMobileActions(page, width);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await verifyPrivatePreview(page, page.getByRole('button', {name: 'Preview', exact: true}));
      expect(writes()).toBe(0);
    });
  }
});
