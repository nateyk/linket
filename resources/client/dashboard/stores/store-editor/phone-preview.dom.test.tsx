/**
 * @vitest-environment jsdom
 */
import {cleanup, render} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {PhonePreview} from './phone-preview';
import {
  PHONE_FRAME_ASPECT,
  PHONE_GEOMETRY,
  PHONE_PREVIEW_SCREEN_STYLE,
  PHONE_STATUS_BAR_TIME_FONT_SIZE,
  scaleFor,
} from './phone-preview.constants';

/**
 * Supply fractional browser layout measurements to the initial render and
 * ResizeObserver because jsdom has no layout.
 */
let observers: Array<{callback: ResizeObserverCallback; targets: Element[]}> =
  [];
const {viewport} = PHONE_GEOMETRY;
const initialSize = {width: 197.4, height: 428.01};
let screenSize = initialSize;

function setScreenWidth(width: number) {
  screenSize = {width, height: (width / viewport.width) * viewport.height};
}

function fireResize() {
  for (const observer of observers) {
    const entries = observer.targets.map(target => ({
      target,
      contentRect: screenSize as DOMRectReadOnly,
      borderBoxSize: [],
      contentBoxSize: [],
      devicePixelContentBoxSize: [],
    }));
    observer.callback(entries, {} as ResizeObserver);
  }
}

beforeEach(() => {
  observers = [];
  screenSize = initialSize;

  class FakeResizeObserver {
    constructor(private callback: ResizeObserverCallback) {}
    observe(target: Element) {
      observers.push({callback: this.callback, targets: [target]});
    }
    unobserve() {}
    disconnect() {
      observers = observers.filter(o => o.callback !== this.callback);
    }
  }
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);

  const readStyle = window.getComputedStyle;
  vi.spyOn(window, 'getComputedStyle').mockImplementation(element =>
    element.classList.contains('screen')
      ? {
          width: `${screenSize.width}px`,
          height: `${screenSize.height}px`,
        } as CSSStyleDeclaration
      : readStyle(element),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function scaleOf(container: HTMLElement): string {
  const document_ = container.querySelector<HTMLElement>(
    '[data-phone-preview-document]',
  );
  return document_?.style.transform ?? '';
}

describe('PhonePreview', () => {
  test('renders the preview and its shell without fetching images', () => {
    const {container} = render(
      <PhonePreview>
        <p>page</p>
      </PhonePreview>,
    );

    expect(container.querySelector('.screen p')?.textContent).toBe('page');
    expect(container.querySelector('img')).toBeNull();
  });

  test('the page sits at the device viewport, unscaled by CSS', () => {
    const {container} = render(<PhonePreview>page</PhonePreview>);
    const document_ = container.querySelector<HTMLElement>(
      '[data-phone-preview-document]',
    )!;

    expect(document_.style.width).toBe(`${PHONE_GEOMETRY.viewport.width}px`);
    expect(document_.style.height).toBe(`${PHONE_GEOMETRY.viewport.height}px`);
    expect(document_.style.transformOrigin).toBe('top left');
    expect(document_.style.getPropertyValue('--safe-top')).toBe(
      `${PHONE_GEOMETRY.safeArea.top}px`,
    );
    expect(document_.style.getPropertyValue('--safe-bottom')).toBe(
      `${PHONE_GEOMETRY.safeArea.bottom}px`,
    );
  });

  test('the screen box matches the constants', () => {
    const {container} = render(<PhonePreview>page</PhonePreview>);
    const screen = container.querySelector<HTMLElement>('.screen')!;
    expect(screen.style.inset).toBe(PHONE_PREVIEW_SCREEN_STYLE.inset);
    expect(screen.className).toContain('overflow-hidden');
  });

  test('the frame uses the bezel-adjusted aspect ratio', () => {
    const {container} = render(<PhonePreview>page</PhonePreview>);
    const frame = container.firstElementChild as HTMLElement;
    expect(frame.style.aspectRatio).toBe(PHONE_FRAME_ASPECT);
  });

  test('the side buttons sit behind the bezel without intercepting the preview', () => {
    const {container} = render(<PhonePreview>page</PhonePreview>);
    const controls = container.querySelector('[data-phone-preview-controls]')!;
    expect(controls.getAttribute('aria-hidden')).toBe('true');
    expect(controls.className).toContain('pointer-events-none');
    expect(controls.className).toContain('-z-10');
    expect(controls.children).toHaveLength(3);
  });

  test('device chrome is inert', () => {
    const {container} = render(<PhonePreview>page</PhonePreview>);

    const statusBar = container.querySelector<HTMLElement>(
      '[aria-hidden="true"].z-\\[2\\]',
    );
    expect(statusBar).toBeTruthy();
    expect(statusBar!.className).toContain('pointer-events-none');
    // The status bar reserves the safe area so it never sits on the island.
    expect(statusBar!.style.height).toBe(`${PHONE_GEOMETRY.safeArea.top}px`);
    // Its own glyphs stay hit-testable, like a real status bar: the strip
    // passes taps through to the preview, but the clock and indicators
    // swallow touches instead of letting them fall into the page beneath.
    const glyphs = statusBar!.querySelectorAll('span');
    expect(glyphs.length).toBeGreaterThan(0);
    for (const glyph of glyphs) {
      expect(glyph.className).toContain('pointer-events-auto');
    }

    const home = container.querySelector<HTMLElement>('.bg-black\\/70');
    expect(home).toBeTruthy();
    expect(home!.className).toContain('pointer-events-none');
    expect(home!.className).toContain('z-[2]');
  });

  test('the island shares the page scale and lets clicks pass through', () => {
    const {container} = render(<PhonePreview>page</PhonePreview>);
    const island = container.querySelector(
      '[data-phone-preview-document] [data-phone-preview-island]',
    );
    expect(island?.getAttribute('aria-hidden')).toBe('true');
    expect(island?.className).toContain('pointer-events-none');
  });

  test('status bar time keeps the device-chrome 15px exemption (font advisory)', () => {
    const {container} = render(<PhonePreview>page</PhonePreview>);

    const statusBar = container.querySelector<HTMLElement>(
      '[aria-hidden="true"].z-\\[2\\]',
    );
    expect(statusBar).toBeTruthy();
    // Sourced from the shared constant so the exemption is documented in
    // one place: real iPhone status-bar chrome, exempt from the type ramp.
    expect(statusBar!.style.fontSize).toBe(
      `${PHONE_STATUS_BAR_TIME_FONT_SIZE}px`,
    );
    expect(PHONE_STATUS_BAR_TIME_FONT_SIZE).toBe(15);
    // The size must come from the shared constant, not an arbitrary
    // utility class (keeps the DESIGN.md detector off this file).
    expect(statusBar!.className).not.toContain('text-[');
  });
});

describe('usePhoneScale', () => {
  test('covers the initial fractional screen before the observer runs', () => {
    const {container} = render(<PhonePreview>page</PhonePreview>);

    expect(scaleOf(container)).toBe(
      `scale(${scaleFor(initialSize.width, initialSize.height)})`,
    );
  });

  test('updates even when a resize changes the screen by less than a pixel', () => {
    const {container} = render(<PhonePreview>page</PhonePreview>);
    setScreenWidth(320);
    fireResize();
    const before = scaleOf(container);

    setScreenWidth(320.2);
    fireResize();

    expect(scaleOf(container)).not.toBe(before);
    expect(scaleOf(container)).toBe(
      `scale(${scaleFor(screenSize.width, screenSize.height)})`,
    );
  });

  test('covers the bottom when the screen height rounds up independently', () => {
    const {container} = render(<PhonePreview>page</PhonePreview>);
    screenSize = {width: 196.5, height: 426.2};
    fireResize();

    const expected = `scale(${426.2 / viewport.height})`;
    expect(scaleOf(container)).toBe(expected);
    fireResize();
    expect(scaleOf(container)).toBe(expected);
  });

  test('the page inside does not re-render when only the scale changes', () => {
    let renders = 0;
    function Page() {
      renders += 1;
      return <p>page</p>;
    }

    const {container} = render(
      <PhonePreview>
        <Page />
      </PhonePreview>,
    );
    const afterMount = renders;

    setScreenWidth(300);
    fireResize();
    setScreenWidth(360);
    fireResize();

    // The whole point of writing the scale to the DOM instead of state.
    expect(renders).toBe(afterMount);
    expect(scaleOf(container)).toBe(
      `scale(${scaleFor(screenSize.width, screenSize.height)})`,
    );
  });

  test('disconnects the screen observer on unmount', () => {
    const {unmount} = render(<PhonePreview>page</PhonePreview>);
    expect(observers).toHaveLength(1);

    unmount();

    expect(observers).toHaveLength(0);
  });
});
