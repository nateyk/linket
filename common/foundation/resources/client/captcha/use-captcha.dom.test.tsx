/** @vitest-environment jsdom */
import {cleanup, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {useCaptcha} from './use-captcha';

vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => ({
    captcha: {
      provider: 'turnstile',
      t_site_key: 'site-key',
      enable: {register: true},
    },
  }),
}));

vi.mock('@common/admin/settings/preview/use-settings-preview-mode', () => ({
  useSettingsPreviewMode: () => ({isInsideSettingsPreview: false}),
}));

vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({
  getBootstrapData: () => ({settings: {captcha: {provider: 'turnstile'}}}),
}));

vi.mock('@ui/utils/loaders/lazy-loader', () => ({
  default: {loadAsset: vi.fn(() => Promise.resolve())},
}));

const turnstile = {render: vi.fn(), remove: vi.fn(), reset: vi.fn()};

beforeEach(() => {
  vi.useFakeTimers();
  (window as any).turnstile = turnstile;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  delete (window as any).turnstile;
  delete (window as any).captchaOnloadCallback;
  document.body.innerHTML = '';
});

function addContainer() {
  const el = document.createElement('div');
  el.id = 'captcha-container';
  document.body.appendChild(el);
  return el;
}

test('renders turnstile when the container is mounted', () => {
  addContainer();
  renderHook(() => useCaptcha('register'));
  vi.runAllTimers();
  expect(turnstile.render).toHaveBeenCalledWith(
    '#captcha-container',
    expect.objectContaining({sitekey: 'site-key', action: 'register'}),
  );
});

test('does not render after unmount (navigating away before timeout fires)', () => {
  const container = addContainer();
  const {unmount} = renderHook(() => useCaptcha('register'));
  unmount();
  container.remove();
  vi.runAllTimers();
  expect(turnstile.render).not.toHaveBeenCalled();
});

test('does not render from script onload callback after unmount', () => {
  delete (window as any).turnstile;
  const {unmount} = renderHook(() => useCaptcha('register'));
  const callback = window.captchaOnloadCallback;
  expect(callback).toBeTypeOf('function');
  unmount();
  expect(window.captchaOnloadCallback).toBeUndefined();
  (window as any).turnstile = turnstile;
  callback?.();
  expect(turnstile.render).not.toHaveBeenCalled();
});
