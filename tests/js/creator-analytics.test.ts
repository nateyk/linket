// @vitest-environment jsdom
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {afterEach, expect, test} from 'vitest';

const source = readFileSync('public/js/creator-analytics.js', 'utf8');
const stateSource = readFileSync('public/js/creator-analytics-state.js', 'utf8');
const consentSource = readFileSync('public/js/creator-analytics-consent.js', 'utf8');

afterEach(() => {
  document.cookie = 'linket_analytics_consent=; Max-Age=0; Path=/';
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

test('analytics waits for consent, limits event data and stops after withdrawal', () => {
  document.head.innerHTML = '<meta id="creator-analytics-config" data-measurement-id="G-TEST123">';
  const globals = {document, window, navigator, location, Element, URL, Event, Date, Set, localStorage};
  runInNewContext(stateSource, globals);
  runInNewContext(source, globals);
  runInNewContext(consentSource, {document, window});
  document.dispatchEvent(new Event('DOMContentLoaded'));
  expect(document.querySelector('script[src*="googletagmanager"]')).toBeNull();
  expect(window.linketCreatorAnalytics?.track('registration_started')).toBe(false);

  const button = (label: string) => [...document.querySelectorAll('button')]
    .find(element => element.textContent === label)!;
  button('Allow analytics').click();
  expect(document.querySelectorAll('script[src*="googletagmanager"]')).toHaveLength(1);
  expect(window.linketCreatorAnalytics?.track('registration_started')).toBe(true);
  expect(window.linketCreatorAnalytics?.track('creator_cta_click', 'private@example.test')).toBe(true);
  const entries = (window as unknown as {dataLayer: IArguments[]}).dataLayer.map(entry => Array.from(entry));
  expect(entries).toContainEqual(['event', 'registration_started', {}]);
  expect(entries).toContainEqual(['event', 'creator_cta_click', {}]);
  expect(JSON.stringify(entries)).not.toContain('private@example.test');

  button('Analytics preferences').click();
  button('Decline').click();
  const count = entries.length;
  expect(window.linketCreatorAnalytics?.track('registration_completed')).toBe(false);
  expect((window as unknown as {dataLayer: IArguments[]}).dataLayer).toHaveLength(count + 1);
  button('Analytics preferences').click();
  button('Allow analytics').click();
  expect(window.linketCreatorAnalytics?.track('registration_completed')).toBe(true);
});
