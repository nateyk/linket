import {cn} from '@ui/utils/cn';
import {CSSProperties, ReactNode, useRef} from 'react';
import {
  PHONE_FRAME_ASPECT,
  PHONE_PREVIEW_DOCUMENT_STYLE,
  PHONE_PREVIEW_SCREEN_STYLE,
} from './phone-preview.constants';
import {PhoneHomeIndicator} from './phone-preview-home-indicator';
import {PhoneStatusBar} from './phone-preview-status-bar';
import {usePhoneScale} from './use-phone-scale';

interface PhonePreviewProps {
  children: ReactNode;
  className?: string;
  /** Escape hatch for the fit rules; the frame's own ratio wins by default. */
  style?: CSSProperties;
}

/**
 * An iPhone 14 Pro viewport: the page inside runs at the device's own logical
 * size (393 × 852) and only the transform shrinks it, so media queries, `dvh`
 * units and `position: fixed` resolve as they do on the phone.
 */
export function PhonePreview({children, className, style}: PhonePreviewProps) {
  const screenRef = useRef<HTMLDivElement>(null);
  usePhoneScale(screenRef);

  return (
    <div
      className={cn(
        'relative isolate shrink-0 rounded-[12%/5.7%] bg-zinc-950 shadow-md ring-1 ring-zinc-500/40',
        className,
      )}
      style={{aspectRatio: PHONE_FRAME_ASPECT, ...style}}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <span className="absolute top-[19%] -left-[0.75%] h-[6%] w-[1.5%] rounded-sm bg-zinc-800" />
        <span className="absolute top-[27%] -left-[0.75%] h-[6%] w-[1.5%] rounded-sm bg-zinc-800" />
        <span className="absolute top-[22%] -right-[0.75%] h-[11%] w-[1.5%] rounded-sm bg-zinc-800" />
      </div>

      <div
        ref={screenRef}
        className="screen absolute overflow-hidden rounded-[10%/4.6%] bg-background"
        style={PHONE_PREVIEW_SCREEN_STYLE}
      >
        <div style={PHONE_PREVIEW_DOCUMENT_STYLE} data-phone-preview-document>
          {children}

          <span
            aria-hidden
            data-phone-preview-island
            className="pointer-events-none absolute top-3 left-1/2 z-20 h-9 w-30 -translate-x-1/2 rounded-full bg-black"
          />
          <PhoneStatusBar />
          <PhoneHomeIndicator />
        </div>
      </div>
    </div>
  );
}
