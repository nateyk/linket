// @vitest-environment jsdom
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';

const source = readFileSync(resolve('public/js/creator-analytics-state.js'), 'utf8');
const fetchPreference = vi.fn(async () => ({ok: true}));

beforeEach(() => {
  document.head.innerHTML = '<meta id="creator-analytics-config" data-measurement-id="G-TEST123" data-authenticated="true" data-consent-url="/api/v1/creator-conversion/consent">';
  document.cookie = 'linket_analytics_consent=denied; Path=/';
  vi.stubGlobal('fetch', fetchPreference);
  fetchPreference.mockClear();
  delete (window as any).dataLayer;
  delete (window as any).gtag;
  (0, eval)(source);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.head.replaceChildren();
});

test('denial does not load analytics and withdraws the account grant', async () => {
  const state = (window as any).linketAnalyticsState;
  expect(state.send('event', 'creator_cta_click')).toBe(false);
  await state.setConsent('denied');
  expect(fetchPreference).toHaveBeenCalledTimes(1);
  expect(JSON.parse((fetchPreference.mock.calls[0] as any)[1].body)).toEqual({decision: 'denied'});
  expect(document.querySelector('script[src*="googletagmanager"]')).toBeNull();
});

test('explicit signed-in consent binds the provider client id before withdrawal', async () => {
  const state = (window as any).linketAnalyticsState;
  const grant = state.setConsent('granted');
  await Promise.resolve();
  const commands = (window as any).dataLayer.map((args: IArguments) => Array.from(args));
  const getId = commands.find((args: unknown[]) => args[0] === 'get');
  expect(getId?.slice(0, 3)).toEqual(['get', 'G-TEST123', 'client_id']);
  getId?.[3]('12345.67890');
  expect(await grant).toBe(true);
  expect(JSON.parse((fetchPreference.mock.calls[0] as any)[1].body))
    .toEqual({decision: 'granted', client_id: '12345.67890'});
  await state.setConsent('denied');
  expect(JSON.parse((fetchPreference.mock.calls[1] as any)[1].body)).toEqual({decision: 'denied'});
  expect(state.send('event', 'creator_cta_click')).toBe(false);
});

test('anonymous consent does not create an account grant', async () => {
  document.getElementById('creator-analytics-config')!.dataset.authenticated = 'false';
  await (window as any).linketAnalyticsState.setConsent('granted');
  expect(fetchPreference).not.toHaveBeenCalled();
});
