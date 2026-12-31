import {ColorSchemeContext} from '@common/core/color-scheme-provider';
import {use, useInsertionEffect, useLayoutEffect, useRef, useSyncExternalStore} from 'react';

type Preview = {element: HTMLElement; root: HTMLElement};
let pending: Preview | undefined;
let graceElapsed = false;

// Only the guest homepage entry calls this. React prepares its content in an
// off-document root, so a slow import or render error cannot erase first paint.
// There are never two connected copies of the header/landmarks/section IDs.
export function prepareHomePreviewRoot() {
  const element = document.querySelector<HTMLElement>('[data-home-preview]');
  const root = document.getElementById('root');
  if (!element || !root || element.parentElement !== root.parentElement) return;
  pending = {element, root};
  root.remove();
}

function previewReady() {
  if (!pending) return true;
  const {element} = pending;
  // Native navigation remains available until dismissed. Never disconnect
  // an anchor while a pointer is held, even if startup takes a long time.
  if (element.dataset.homePointer || element.querySelector('[data-home-menu][open]')) return false;
  return graceElapsed || !element.querySelector('.home-preview-faq details[open]');
}

function subscribeToPreview(onChange: () => void) {
  const element = pending?.element;
  if (!element) return () => {};
  element.addEventListener('home-preview-idle', onChange);
  const timeout = setTimeout(() => {
    graceElapsed = true;
    onChange();
  }, 7000);
  const cleanup = () => {
    clearTimeout(timeout);
    element.removeEventListener('home-preview-idle', onChange);
    element.removeEventListener('home-preview-disposed', cleanup);
  };
  element.addEventListener('home-preview-disposed', cleanup, {once: true});
  return cleanup;
}

// React checks an external store snapshot before a concurrent commit. If a
// late pointerdown/menu opening occurs after render begins, it rechecks this
// gate rather than disconnecting the native control during activation.
export function useHomePreviewReady() {
  return useSyncExternalStore(subscribeToPreview, previewReady, () => true);
}

function visible(elements: Element[]) {
  return elements.find(element => element.getClientRects().length > 0) as HTMLElement | undefined;
}

function findSection(root: HTMLElement, id: string) {
  return root.querySelector<HTMLElement>('#' + CSS.escape(id));
}

function sectionAtViewport(element: HTMLElement) {
  if (window.scrollY < 80) return undefined;
  const focused = document.activeElement?.closest<HTMLElement>('.creator-home-fallback > [id], #pricing-section');
  if (focused && element.contains(focused)) return focused;
  const sections = Array.from(element.querySelectorAll<HTMLElement>('.creator-home-fallback > [id], #pricing-section'));
  return sections.filter(section => section.getBoundingClientRect().top <= 80).at(-1);
}

function restoreFocus(element: HTMLElement, root: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !element.contains(active)) return () => {};
  const step = active.closest<HTMLElement>('[data-home-step]');
  const stepSection = step?.closest('[data-home-step-group]')?.closest('[id]');
  const href = active.closest('a[href]')?.getAttribute('href');
  const label = active.getAttribute('aria-label') ?? active.textContent?.trim();
  return () => {
    if (stepSection?.id && step) {
      findSection(root, stepSection.id)?.querySelectorAll<HTMLElement>('[role="tab"]')[Number(step.dataset.homeStep)]?.focus({preventScroll: true});
      return;
    }
    const candidates = Array.from(root.querySelectorAll<HTMLElement>('a[href], button, [role="tab"]'));
    const target = href
      ? visible(candidates.filter(candidate => candidate.getAttribute('href') === href))
      : visible(candidates.filter(candidate => (candidate.getAttribute('aria-label') ?? candidate.textContent?.trim()) === label));
    target?.focus({preventScroll: true});
  };
}

function restoreDetails(element: HTMLElement, root: HTMLElement) {
  const question = element.querySelector<HTMLElement>('.home-preview-faq details[open] > summary')?.textContent?.trim();
  return () => {
    if (!question) return;
    const buttons = Array.from(root.querySelectorAll<HTMLElement>('button'));
    visible(buttons.filter(button => button.textContent?.trim() === question && button.getAttribute('aria-expanded') !== 'true'))?.click();
  };
}

function restoreJourney(element: HTMLElement, root: HTMLElement) {
  const active = Array.from(element.querySelectorAll<HTMLElement>('[data-home-step-group]')).flatMap(group => {
    const index = Number(group.querySelector<HTMLElement>('[data-home-step][aria-selected="true"]')?.dataset.homeStep ?? 0);
    const section = group.closest('[id]');
    return index > 0 && section?.id ? [{id: section.id, index}] : [];
  });
  return () => {
    active.forEach(({id, index}) => {
      findSection(root, id)?.querySelectorAll<HTMLElement>('[role="tab"]')[index]?.click();
    });
  };
}

function attachPreview({element, root}: Preview) {
  const anchor = sectionAtViewport(element);
  const oldTop = anchor?.getBoundingClientRect().top;
  const focus = restoreFocus(element, root);
  const details = restoreDetails(element, root);
  const journey = restoreJourney(element, root);
  element.dispatchEvent(new Event('home-preview-disposed'));
  element.replaceWith(root);
  return () => {
    if (anchor?.id && oldTop !== undefined) {
      const target = findSection(root, anchor.id);
      if (target) window.scrollBy({top: target.getBoundingClientRect().top - oldTop, behavior: 'instant'});
    }
    journey();
    focus();
    details();
    document.dispatchEvent(new Event('home-preview-mounted'));
  };
}

export function useHomePreviewHandoff() {
  const restore = useRef<(() => void) | undefined>(undefined);
  const desiredScheme = useRef<'light' | 'dark' | undefined>(undefined);
  const {colorScheme, setColorScheme} = use(ColorSchemeContext);

  // This is intentionally in the mutation/insertion phase, before any
  // descendant layout effects. Base UI tabs/accordion and focus/geometry
  // logic require their elements to be connected before measuring or
  // resolving aria-labelledby IDs. The external-store gate above ensures
  // the native preview has no in-flight pointer/menu before this commit.
  useInsertionEffect(() => {
    if (!pending) return;
    desiredScheme.current = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    restore.current = attachPreview(pending);
    pending = undefined;
  }, []);

  useLayoutEffect(() => {
    if (!restore.current) return;
    const apply = restore.current;
    restore.current = undefined;
    apply();
    if (desiredScheme.current && desiredScheme.current !== colorScheme) {
      setColorScheme(desiredScheme.current);
    }
  }, [colorScheme, setColorScheme]);
}
