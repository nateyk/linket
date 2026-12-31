import {ColorSchemeContext} from '@common/core/color-scheme-provider';
import {use, useLayoutEffect} from 'react';

type Preview = {element: HTMLElement; root: HTMLElement};
let pending: Preview | undefined;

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

function visible(elements: Element[]) {
  return elements.find(element => element.getClientRects().length > 0) as HTMLElement | undefined;
}

function findSection(root: HTMLElement, id: string) {
  return root.querySelector<HTMLElement>('#' + CSS.escape(id));
}

function sectionAtViewport(element: HTMLElement) {
  if (window.scrollY < 80) return undefined;
  const sections = Array.from(element.querySelectorAll<HTMLElement>('.creator-home-fallback > [id], #pricing-section'));
  return sections.filter(section => section.getBoundingClientRect().top <= 80).at(-1);
}

function restoreFocus(element: HTMLElement, root: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !element.contains(active)) return () => {};
  const href = active.closest('a[href]')?.getAttribute('href');
  const label = active.getAttribute('aria-label') ?? active.textContent?.trim();
  return () => {
    const candidates = Array.from(root.querySelectorAll<HTMLElement>('a[href], button, [role="tab"]'));
    const target = href
      ? visible(candidates.filter(candidate => candidate.getAttribute('href') === href))
      : visible(candidates.filter(candidate => (candidate.getAttribute('aria-label') ?? candidate.textContent?.trim()) === label));
    target?.focus({preventScroll: true});
  };
}

function restoreDetails(element: HTMLElement, root: HTMLElement) {
  const mobileOpen = !!element.querySelector('[data-home-menu][open] > summary[aria-label]');
  const openDesktop = Array.from(element.querySelectorAll<HTMLElement>('nav[aria-label] [data-home-menu][open] > summary'))
    .find(summary => summary.getClientRects().length > 0 && !summary.closest('[aria-label="Mobile navigation"]'));
  const question = element.querySelector<HTMLElement>('.home-preview-faq details[open] > summary')?.textContent?.trim();
  return () => {
    const buttons = Array.from(root.querySelectorAll<HTMLElement>('button'));
    if (mobileOpen) {
      visible(buttons.filter(button => button.getAttribute('aria-label') === element.querySelector('[data-home-menu][open] > summary[aria-label]')?.getAttribute('aria-label')))?.click();
    } else if (openDesktop) {
      visible(buttons.filter(button => button.textContent?.trim() === openDesktop.textContent?.trim()))?.focus({preventScroll: true});
    }
    if (question) {
      visible(buttons.filter(button => button.textContent?.trim() === question && button.getAttribute('aria-expanded') !== 'true'))?.click();
    }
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

function swapPreview({element, root}: Preview) {
  const anchor = sectionAtViewport(element);
  const oldTop = anchor?.getBoundingClientRect().top;
  const focus = restoreFocus(element, root);
  const details = restoreDetails(element, root);
  const journey = restoreJourney(element, root);
  element.dispatchEvent(new Event('home-preview-disposed'));
  element.replaceWith(root);
  if (anchor?.id && oldTop !== undefined) {
    const target = findSection(root, anchor.id);
    if (target) window.scrollBy({top: target.getBoundingClientRect().top - oldTop, behavior: 'instant'});
  }
  journey();
  focus();
  details();
}

export function useHomePreviewHandoff() {
  const {setColorScheme} = use(ColorSchemeContext);
  useLayoutEffect(() => {
    if (!pending) return;
    const preview = pending;
    let timeout: ReturnType<typeof setTimeout>;
    const onTheme = () => setColorScheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    function finish(force = false) {
      if (pending !== preview) return;
      const {element} = preview;
      if (!force && (element.dataset.homePointer || element.querySelector('[data-home-menu][open], .home-preview-faq details[open]'))) return;
      // Once the full route commits, replace the still-usable preview in one
      // DOM operation. An open menu or in-flight pointer gets a bounded grace
      // period; the focus/selected section is preserved if the grace expires.
      pending = undefined;
      cleanup();
      swapPreview(preview);
    }
    const onIdle = () => finish();
    function cleanup() {
      clearTimeout(timeout);
      preview.element.removeEventListener('home-preview-idle', onIdle);
      preview.element.removeEventListener('home-preview-theme', onTheme);
    }
    preview.element.addEventListener('home-preview-idle', onIdle);
    preview.element.addEventListener('home-preview-theme', onTheme);
    timeout = setTimeout(() => finish(true), 7000);
    finish();
    return cleanup;
  }, [setColorScheme]);
}
