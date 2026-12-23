(() => {
  const config = document.getElementById('creator-analytics-config');
  const measurementId = config?.dataset.measurementId;
  if (!measurementId || !/^G-[A-Z0-9]+$/.test(measurementId)) return;

  const cookieName = 'linket_analytics_consent';
  const privacySignal = () => navigator.globalPrivacyControl === true;
  const hasChoice = value => document.cookie.split('; ').includes(cookieName + '=' + value);
  const consent = () => !privacySignal() && hasChoice('granted');
  let loaded = false;
  let preferenceRequest = Promise.resolve(true);

  const load = () => {
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window['ga-disable-' + measurementId] = false;
    window.gtag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied',
    });
    window.gtag('js', new Date());
    window.gtag('config', measurementId, {
      send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(measurementId);
    document.head.appendChild(script);
  };
  const send = (...args) => {
    if (!consent()) return false;
    load();
    window.gtag(...args);
    return true;
  };

  const savePreference = (decision, clientId) => {
    if (!config.dataset.consentUrl || (decision === 'granted' && config.dataset.authenticated !== 'true')) return Promise.resolve(true);
    const xsrf = document.cookie.split('; ').find(c => c.startsWith('XSRF-TOKEN='))?.slice(11);
    return fetch(config.dataset.consentUrl, {
      method: 'POST', credentials: 'same-origin',
      headers: {'Content-Type': 'application/json', Accept: 'application/json',
        ...(xsrf ? {'X-XSRF-TOKEN': decodeURIComponent(xsrf)} : {})},
      body: JSON.stringify({decision, ...(clientId ? {client_id: clientId} : {})}),
    }).then(response => response.ok).catch(() => false);
  };

  const syncDecision = value => {
    // Serialize changes so a later withdrawal cannot be overtaken by a grant.
    preferenceRequest = preferenceRequest.then(async () => {
      if (value === 'denied') return savePreference('denied');
      if (!consent() || config.dataset.authenticated !== 'true') return true;
      load();
      const clientId = await new Promise(resolve => {
        const timer = setTimeout(() => resolve(null), 8000);
        window.gtag('get', measurementId, 'client_id', id => {
          clearTimeout(timer);
          resolve(typeof id === 'string' ? id : null);
        });
      });
      if (!consent() || !clientId || !/^\d{1,20}\.\d{1,20}$/.test(clientId)) return false;
      return savePreference('granted', clientId);
    }).catch(() => false);
    return preferenceRequest;
  };

  const setConsent = value => {
    if (value !== 'granted' && value !== 'denied') return Promise.resolve(false);
    if (value === 'granted' && privacySignal()) return Promise.resolve(false);
    document.cookie = cookieName + '=' + value + '; Path=/; Max-Age=15552000; SameSite=Lax' +
      (location.protocol === 'https:' ? '; Secure' : '');
    if (loaded) {
      window['ga-disable-' + measurementId] = value === 'denied';
      window.gtag('consent', 'update', {analytics_storage: value});
    }
    if (value === 'denied') {
      try { localStorage.removeItem('linket-pending-product-conversions'); } catch {}
    }
    window.dispatchEvent(new Event('linket-analytics-consent'));
    return syncDecision(value);
  };

  if (privacySignal() && (config.dataset.authenticated === 'true' || hasChoice('granted'))) {
    void syncDecision('denied');
  }
  window.linketAnalyticsState = {
    consent, send, setConsent, privacySignal, hasDecision: () => hasChoice('denied'),
  };
})();
