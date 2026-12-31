<script>
  (() => {
    const preview = document.querySelector('[data-home-preview]');
    if (!preview) return;
    const notify = () => preview.dispatchEvent(new Event('home-preview-idle'));
    const listeners = new AbortController();
    const capture = {capture: true, signal: listeners.signal};
    let pointerTimeout;
    const clearPointer = () => {
      clearTimeout(pointerTimeout);
      delete preview.dataset.homePointer;
      notify();
    };
    // Keep native anchors alive until pointer activation has finished. A
    // React commit between pointerdown and click otherwise loses the click.
    preview.addEventListener('pointerdown', () => {
      preview.dataset.homePointer = 'active';
      clearTimeout(pointerTimeout);
      notify();
      // Keep the pressed target connected until pointerup/cancel or blur.
    }, capture);
    document.addEventListener('pointerup', () => {
      if (preview.dataset.homePointer) {
        clearTimeout(pointerTimeout);
        pointerTimeout = setTimeout(clearPointer, 350);
      }
    }, capture);
    document.addEventListener('pointercancel', clearPointer, capture);
    preview.addEventListener('click', () => {
      if (preview.dataset.homePointer) {
        clearTimeout(pointerTimeout);
        pointerTimeout = setTimeout(clearPointer, 80);
      }
    }, capture);
    window.addEventListener('blur', clearPointer, {signal: listeners.signal});

    // Native details/summary remains usable if the external app never loads.
    // Close a menu on a same-document link, Escape, or an outside press.
    const menus = () => [...preview.querySelectorAll('[data-home-menu][open]')];
    function closeMenusExcept(target) {
      menus().forEach(menu => { if (!menu.contains(target)) menu.open = false; });
    }
    document.addEventListener('pointerdown', event => closeMenusExcept(event.target), capture);
    window.addEventListener('resize', () => {
      menus().forEach(menu => { if (!menu.getClientRects().length) menu.open = false; });
    }, {signal: listeners.signal});
    preview.addEventListener('toggle', notify, capture);
    preview.addEventListener('focusout', () => setTimeout(notify, 0));
    preview.addEventListener('click', event => {
      const link = event.target.closest('[data-home-menu] a');
      if (link) closeMenusExcept(null);
      const themeToggle = event.target.closest('[data-home-theme]');
      if (themeToggle) {
        const html = document.documentElement;
        const next = html.classList.contains('dark') ? 'light' : 'dark';
        html.classList.toggle('dark', next === 'dark');
        html.classList.toggle('light', next === 'light');
        document.cookie = 'be-color-scheme=' + next + '; path=/; max-age=604800; SameSite=Lax';
        const themeColor = document.querySelector('meta[name="theme-color"]');
        if (themeColor) themeColor.content = getComputedStyle(html).getPropertyValue('--be-background').trim();
        setThemeLabels();
        preview.dispatchEvent(new Event('home-preview-theme'));
      }
      const tab = event.target.closest('[data-home-step]');
      if (tab) activateStep(tab);
    });

    function setThemeLabels() {
      const dark = document.documentElement.classList.contains('dark');
      preview.querySelectorAll('[data-home-theme]').forEach(toggle => {
        toggle.setAttribute('aria-label', dark ? toggle.dataset.lightLabel : toggle.dataset.darkLabel);
      });
    }
    function activateStep(tab) {
      const group = tab.closest('[data-home-step-group]');
      group.querySelectorAll('[data-home-step]').forEach(button => {
        const active = button === tab;
        button.setAttribute('aria-selected', active ? 'true' : 'false');
        button.tabIndex = active ? 0 : -1;
      });
      group.querySelectorAll('[data-home-step-panel]').forEach(panel => {
        panel.hidden = panel.dataset.homeStepPanel !== tab.dataset.homeStep;
      });
    }
    preview.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        const menu = event.target.closest('[data-home-menu][open]');
        if (menu) {
          menu.open = false;
          menu.querySelector('summary')?.focus();
        }
      }
      const tab = event.target.closest('[data-home-step]');
      if (!tab || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      const items = [...tab.closest('[data-home-step-group]').querySelectorAll('[data-home-step]')];
      const index = items.indexOf(tab);
      const previous = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
        (index + (previous ? -1 : 1) + items.length) % items.length;
      event.preventDefault();
      items[next].focus();
      activateStep(items[next]);
    });
    preview.addEventListener('home-preview-disposed', () => {
      clearTimeout(pointerTimeout);
      listeners.abort();
    }, {once: true});
    setThemeLabels();
  })();
</script>
<noscript>
  <style>
    [data-home-preview] [data-home-theme], [data-home-preview] [data-home-step-group] [role="tablist"] { display: none; }
    [data-home-preview] [data-home-step-panel][hidden] { display: block !important; }
  </style>
</noscript>
