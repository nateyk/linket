(() => {
  const config = document.getElementById('creator-analytics-config');
  const measurementId = config?.dataset.measurementId;
  if (!measurementId || !/^G-[A-Z0-9]+$/.test(measurementId)) return;

  const cookieName = 'linket_analytics_consent';
  const allowedEvents = new Set([
    'creator_cta_click', 'registration_started', 'registration_completed',
    'storefront_created', 'first_product_published',
  ]);
  const sources = new Set(['home', 'feature', 'about', 'pricing', 'help']);
  const publicPaths = new Set(['/', '/pricing', '/register', '/hc', '/blog',
    '/features/downloads', '/features/courses', '/features/link-in-bio',
    '/features/storefront-builder', '/features/about-linket']);
  const privacySignal = () => navigator.globalPrivacyControl === true;
  const consent = () => !privacySignal() && document.cookie.split('; ').includes(cookieName + '=granted');
  let loaded = false;
  let lastPage;
  const pageView = path => {
    if (!loaded || !consent()) return;
    const safePath = publicPaths.has(path) ? path : path.startsWith('/dashboard') ? '/dashboard' : '/app';
    if (safePath === lastPage) return;
    lastPage = safePath;
    window.gtag('event', 'page_view', {
      page_location: location.origin + safePath, page_title: 'Linket', page_referrer: '',
    });
  };
  const load = () => {
    if (!consent() || loaded) return;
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
    pageView(location.pathname);
  };
  const track = (event, source) => {
    if (!consent() || !allowedEvents.has(event)) return false;
    load();
    const params = source && sources.has(source) ? {source_section: source} : {};
    window.gtag('event', event, params);
    return true;
  };
  window.linketCreatorAnalytics = {track, consent, pageView};
  load();

  const setConsent = value => {
    document.cookie = cookieName + '=' + value + '; Path=/; Max-Age=15552000; SameSite=Lax' +
      (location.protocol === 'https:' ? '; Secure' : '');
    if (value === 'granted') {
      if (loaded) {
        window['ga-disable-' + measurementId] = false;
        window.gtag('consent', 'update', {analytics_storage: 'granted'});
      } else load();
    }
    else if (loaded) {
      window['ga-disable-' + measurementId] = true;
      window.gtag('consent', 'update', {analytics_storage: 'denied'});
    }
    if (value === 'denied') {
      try { localStorage.removeItem('linket-pending-product-conversions'); } catch {}
    }
    window.dispatchEvent(new Event('linket-analytics-consent'));
  };
  const sourceForPath = path => {
    if (path === '/') return 'home';
    if (path === '/pricing') return 'pricing';
    if (path.startsWith('/hc')) return 'help';
    if (path === '/features/about-linket') return 'about';
    if (path.startsWith('/features/')) return 'feature';
    return null;
  };
  const handleCreatorClick = event => {
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link) return;
    const destination = new URL(link.href, location.href);
    if (destination.origin !== location.origin || destination.pathname !== '/register') return;
    const source = link.dataset.creatorCta || sourceForPath(location.pathname);
    if (source) track('creator_cta_click', source);
  };
  document.addEventListener('click', handleCreatorClick, true);
  document.addEventListener('DOMContentLoaded', () => {
    if (privacySignal()) return;
    const panel = document.createElement('div');
    panel.setAttribute('aria-label', 'Analytics preferences');
    panel.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:45;max-width:min(360px,calc(100vw - 24px));font:14px/1.45 system-ui;color:var(--be-foreground,#172033);background:var(--be-background,#fff);border:1px solid var(--be-border,#aab3c0);border-radius:8px;padding:10px;';
    const render = () => {
      panel.replaceChildren();
      const button = (label, action) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.textContent = label;
        el.style.cssText = 'font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:5px;padding:5px 9px;margin:5px 5px 0 0;cursor:pointer;';
        el.addEventListener('click', action);
        panel.appendChild(el);
      };
      if (consent() || document.cookie.split('; ').includes(cookieName + '=denied')) {
        button('Analytics preferences', () => { panel.dataset.open = 'true'; render(); });
        if (!panel.dataset.open) { panel.style.padding = '0 5px 5px'; return; }
      }
      panel.style.padding = '10px';
      const text = document.createElement('div');
      text.textContent = 'Allow optional analytics to help us understand creator signups?';
      panel.appendChild(text);
      button('Allow analytics', () => { setConsent('granted'); delete panel.dataset.open; render(); });
      button('Decline', () => { setConsent('denied'); delete panel.dataset.open; render(); });
    };
    render();
    document.body.appendChild(panel);
  });
})();
