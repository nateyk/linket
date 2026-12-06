import {RefObject, useLayoutEffect} from 'react';
import {scaleFor} from './phone-preview.constants';

/**
 * Scales the fixed-size storefront viewport to cover the phone's screen.
 * ResizeObserver reports fractional layout dimensions before paint. Apply the
 * transform directly so the iframe stays mounted and covers the screen during
 * resizing.
 */
export function usePhoneScale(screenRef: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const screen = screenRef.current;
    // The scaled document is the one child that carries the transform.
    const document_ = screen?.querySelector<HTMLElement>(
      '[data-phone-preview-document]',
    );
    if (!screen || !document_) return;

    let lastScale = -1;

    const apply = (width: number, height: number) => {
      const scale = scaleFor(width, height);
      if (scale === lastScale) return;
      lastScale = scale;
      document_.style.transform = `scale(${scale})`;
    };

    // Computed layout size also works inside the drawer's animated transform.
    const initialSize = getComputedStyle(screen);
    apply(
      Number.parseFloat(initialSize.width) || 0,
      Number.parseFloat(initialSize.height) || 0,
    );
    const observer = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect;
      apply(width, height);
    });
    observer.observe(screen);

    return () => observer.disconnect();
  }, [screenRef]);
}
