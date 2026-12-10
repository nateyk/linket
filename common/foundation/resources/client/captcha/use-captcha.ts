import {useSettingsPreviewMode} from '@common/admin/settings/preview/use-settings-preview-mode';
import {CaptchaAction} from '@common/core/settings/base-backend-settings';
import {useSettings} from '@ui/settings/use-settings';
import lazyLoader from '@ui/utils/loaders/lazy-loader';
import {useCallback, useEffect, useRef, useState} from 'react';

type Provider = 'turnstile' | 'recaptcha';
const onReady = new Set<() => void>();

export function useCaptcha(action: CaptchaAction, disabled = false) {
  const {isInsideSettingsPreview} = useSettingsPreviewMode();
  const settings = useSettings();
  const provider: Provider =
    settings.captcha?.provider === 'turnstile' ? 'turnstile' : 'recaptcha';
  const siteKey =
    provider === 'recaptcha'
      ? settings.captcha?.g_site_key
      : settings.captcha?.t_site_key;
  const captchaEnabled = !!(
    !isInsideSettingsPreview &&
    siteKey &&
    settings.captcha?.enable?.[action] &&
    !disabled
  );

  const captchaRef = useRef<HTMLDivElement>(null);
  const resetRef = useRef<(() => void) | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);

  useEffect(() => {
    setCaptchaToken(null);
    const container = captchaRef.current;
    if (!captchaEnabled || !siteKey || !container) return;

    let cancelled = false;
    let rendered = false;
    let removeWidget: (() => void) | undefined;
    const mount = document.createElement('div');
    container.appendChild(mount);

    const isCurrent = () =>
      !cancelled && captchaRef.current === container && mount.isConnected;
    const clearToken = () => {
      if (isCurrent()) setCaptchaToken(null);
    };
    const renderCaptcha = () => {
      if (!isCurrent() || rendered) return;

      const options = {
        sitekey: siteKey,
        action,
        callback: (token: string) => {
          if (isCurrent()) setCaptchaToken(token);
        },
        'expired-callback': clearToken,
        'error-callback': clearToken,
      };

      if (provider === 'turnstile') {
        const api = window.turnstile;
        if (!api?.render) return;
        rendered = true;
        const id = api.render(mount, options);
        if (id != null) {
          resetRef.current = () => api.reset(id);
          removeWidget = () => api.remove(id);
        }
      } else {
        const api = window.grecaptcha;
        if (!api?.render) return;
        rendered = true;
        const id = api.render(mount, options);
        resetRef.current = () => api.reset(id);
        removeWidget = () => api.reset(id);
      }
    };

    // Both provider scripts use this callback. Each live instance checks its
    // own provider and element, including after React StrictMode remounts.
    onReady.add(renderCaptcha);
    window.captchaOnloadCallback = () => {
      onReady.forEach(callback => callback());
    };
    renderCaptcha();
    if (!rendered) {
      void loadCaptchaScript(provider).then(renderCaptcha);
    }

    return () => {
      cancelled = true;
      onReady.delete(renderCaptcha);
      resetRef.current = null;
      removeWidget?.();
      mount.remove();
    };
  }, [captchaEnabled, siteKey, provider, action]);

  const resetCaptcha = useCallback(() => {
    setCaptchaToken(null);
    resetRef.current?.();
  }, []);

  return {captchaToken, captchaEnabled, resetCaptcha, captchaRef};
}

function loadCaptchaScript(provider: Provider) {
  if (provider === 'turnstile') {
    return lazyLoader.loadAsset(
      'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=captchaOnloadCallback&render=explicit',
      {id: 'turnstile-js'},
    );
  }
  return lazyLoader.loadAsset(
    'https://www.google.com/recaptcha/api.js?onload=captchaOnloadCallback&render=explicit',
    {id: 'recaptcha-js'},
  );
}
