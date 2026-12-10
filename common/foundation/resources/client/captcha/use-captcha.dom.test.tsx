/** @vitest-environment jsdom */
import {act, cleanup, render, screen} from '@testing-library/react';
import {StrictMode} from 'react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {useCaptcha} from './use-captcha';

const mocks = vi.hoisted(() => ({
  loadAsset: vi.fn(),
  render: vi.fn(),
  reset: vi.fn(),
  remove: vi.fn(),
  settings: {captcha: {provider: 'turnstile', t_site_key: 'test-key', g_site_key: 'google-key', enable: {register: true}}},
}));

vi.mock('@common/admin/settings/preview/use-settings-preview-mode', () => ({
  useSettingsPreviewMode: () => ({isInsideSettingsPreview: false}),
}));
vi.mock('@ui/settings/use-settings', () => ({
  useSettings: () => mocks.settings,
}));
vi.mock('@ui/utils/loaders/lazy-loader', () => ({
  default: {loadAsset: mocks.loadAsset},
}));

function Challenge({disabled = false}: {disabled?: boolean}) {
  const {captchaRef, captchaEnabled, captchaToken, resetCaptcha} = useCaptcha('register', disabled);
  return <>
    {captchaEnabled && <div ref={captchaRef} data-testid="challenge" />}
    <output>{captchaToken ?? 'empty'}</output>
    <button onClick={resetCaptcha}>Reset</button>
  </>;
}

function ready() {
  window.turnstile = {
    render: mocks.render,
    reset: mocks.reset,
    remove: mocks.remove,
  } as unknown as NonNullable<Window['turnstile']>;
  act(() => window.captchaOnloadCallback?.());
}

beforeEach(() => {
  mocks.settings.captcha.provider = 'turnstile';
  mocks.loadAsset.mockImplementation(() => new Promise<void>(() => {}));
  mocks.render.mockReturnValue('widget-1');
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window, 'turnstile');
  delete window.grecaptcha;
  delete window.captchaOnloadCallback;
  vi.resetAllMocks();
});

it('ignores a delayed script callback after navigating away', () => {
  const page = render(<Challenge />);
  const callback = window.captchaOnloadCallback;
  page.unmount();
  ready();
  act(() => callback?.());
  expect(mocks.render).not.toHaveBeenCalled();
});

it('renders once into the current instance after a StrictMode remount', () => {
  render(<StrictMode><Challenge /></StrictMode>);
  ready();
  ready();
  expect(mocks.render).toHaveBeenCalledTimes(1);
  const [element, options] = mocks.render.mock.calls[0]!;
  expect(screen.getByTestId('challenge').contains(element)).toBe(true);
  act(() => options.callback('token'));
  expect(screen.getByText('token')).toBeTruthy();
  act(() => options['expired-callback']());
  expect(screen.getByText('empty')).toBeTruthy();
});

it('removes only the widget it owns and ignores stale token callbacks', () => {
  const page = render(<Challenge />);
  ready();
  const options = mocks.render.mock.calls[0]![1];
  page.rerender(<Challenge disabled />);
  expect(mocks.remove).toHaveBeenCalledWith('widget-1');
  act(() => options.callback('stale-token'));
  expect(screen.getByText('empty')).toBeTruthy();
});

it('waits for the configured provider rather than rendering with the other SDK', () => {
  window.grecaptcha = {render: vi.fn(), reset: vi.fn()};
  render(<Challenge />);
  expect(mocks.loadAsset).toHaveBeenCalledWith(expect.stringContaining('challenges.cloudflare.com'), {id: 'turnstile-js'});
  expect(window.grecaptcha.render).not.toHaveBeenCalled();
  ready();
  expect(mocks.render).toHaveBeenCalledTimes(1);
});
