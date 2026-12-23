document.addEventListener('DOMContentLoaded', () => {
  const analytics = window.linketCreatorAnalytics;
  if (!analytics || analytics.privacySignal()) return;

  const panel = document.createElement('div');
  panel.setAttribute('aria-label', 'Analytics preferences');
  panel.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:45;max-width:min(360px,calc(100vw - 24px));font:14px/1.45 system-ui;color:var(--be-foreground,#172033);background:var(--be-background,#fff);border:1px solid var(--be-border,#aab3c0);border-radius:8px;padding:10px;';

  const button = (label, action) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.style.cssText = 'font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:5px;padding:5px 9px;margin:5px 5px 0 0;cursor:pointer;';
    el.addEventListener('click', action);
    panel.appendChild(el);
  };

  const choose = async value => {
    const saved = await analytics.setConsent(value);
    delete panel.dataset.open;
    if (!saved) panel.dataset.error = 'true';
    else delete panel.dataset.error;
    render();
  };
  const render = () => {
    panel.replaceChildren();
    if (analytics.consent() || analytics.hasDecision()) {
      button('Analytics preferences', () => { panel.dataset.open = 'true'; render(); });
      if (!panel.dataset.open && !panel.dataset.error) { panel.style.padding = '0 5px 5px'; return; }
    }
    panel.style.padding = '10px';
    const text = document.createElement('div');
    text.setAttribute('aria-live', 'polite');
    const signedIn = document.getElementById('creator-analytics-config')?.dataset.authenticated === 'true';
    text.textContent = panel.dataset.error
      ? 'Your account preference could not be saved. Please try again.'
      : signedIn
        ? 'Allow optional analytics for creator signups and milestones, including your first approved publication?'
        : 'Allow optional analytics to help us understand creator signups?';
    panel.appendChild(text);
    button('Allow analytics', () => void choose('granted'));
    button('Decline', () => void choose('denied'));
  };
  render();
  document.body.appendChild(panel);
});
