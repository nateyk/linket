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
        'relative isolate shrink-0 rounded-[12%/5.7%] before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:bg-zinc-950 before:shadow-md before:ring-1 before:ring-zinc-500/40',
        className,
      )}
      style={{aspectRatio: PHONE_FRAME_ASPECT, ...style}}
    >
      <div
        aria-hidden
        data-phone-preview-controls
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <span className="absolute top-[20%] -left-[1%] h-[5.5%] w-[2.5%] rounded-l-sm bg-linear-to-r from-zinc-600 to-zinc-900" />
        <span className="absolute top-[27%] -left-[1%] h-[5.5%] w-[2.5%] rounded-l-sm bg-linear-to-r from-zinc-600 to-zinc-900" />
        <span className="absolute top-[23%] -right-[1%] h-[9%] w-[2.5%] rounded-r-sm bg-linear-to-l from-zinc-600 to-zinc-900" />
      </div>

      <div
        ref={screenRef}
        className="screen absolute overflow-hidden rounded-[10%/4.6%] bg-zinc-950"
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
