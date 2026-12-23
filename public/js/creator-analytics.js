(() => {
  const state = window.linketAnalyticsState;
  if (!state) return;

  const events = new Set([
    'creator_cta_click', 'registration_started', 'registration_completed',
    'storefront_created', 'first_product_published',
  ]);
  const sources = new Set(['home', 'feature', 'about', 'pricing', 'help']);
  const publicPaths = new Set(['/', '/pricing', '/register', '/hc', '/blog',
    '/features/downloads', '/features/courses', '/features/link-in-bio',
    '/features/storefront-builder', '/features/about-linket']);
  let lastPage;

  const pageView = path => {
    const safePath = publicPaths.has(path) ? path : path.startsWith('/dashboard') ? '/dashboard' : '/app';
    if (safePath === lastPage) return;
    const sent = state.send('event', 'page_view', {
      page_location: location.origin + safePath, page_title: 'Linket', page_referrer: '',
    });
    if (sent) lastPage = safePath;
  };
  const track = (event, source) => {
    if (!events.has(event)) return false;
    const params = source && sources.has(source) ? {source_section: source} : {};
    return state.send('event', event, params);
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

  window.linketCreatorAnalytics = {
    track, pageView, consent: state.consent, setConsent: state.setConsent,
    hasDecision: state.hasDecision, privacySignal: state.privacySignal,
  };
  pageView(location.pathname);
  window.addEventListener('linket-analytics-consent', () => pageView(location.pathname));
  document.addEventListener('click', handleCreatorClick, true);
})();
