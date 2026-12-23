(() => {
  const measurementId = document.getElementById('creator-analytics-config')?.dataset.measurementId;
  if (!measurementId || !/^G-[A-Z0-9]+$/.test(measurementId)) return;

  const cookieName = 'linket_analytics_consent';
  const privacySignal = () => navigator.globalPrivacyControl === true;
  const hasChoice = value => document.cookie.split('; ').includes(cookieName + '=' + value);
  const consent = () => !privacySignal() && hasChoice('granted');
  let loaded = false;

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
  const setConsent = value => {
    if (value !== 'granted' && value !== 'denied') return;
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
  };

  window.linketAnalyticsState = {
    consent, send, setConsent, privacySignal, hasDecision: () => hasChoice('denied'),
  };
})();
