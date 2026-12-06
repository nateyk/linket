import type {CSSProperties} from 'react';

export const PHONE_GEOMETRY = {
  /**
   * The page's logical viewport. The screen is this many CSS pixels wide and
   * tall before scaling, so media queries, `dvh` units and `position: fixed`
   * inside the frame resolve exactly as they do on the device.
   */
  viewport: {
    width: 393,
    height: 852,
  },

  /** Device insets: status bar plus Dynamic Island above, indicator below. */
  safeArea: {
    top: 59,
    bottom: 34,
  },
} as const;

const {viewport, safeArea} = PHONE_GEOMETRY;
const bezel = 12;
const frameWidth = viewport.width + bezel * 2;
const frameHeight = viewport.height + bezel * 2;

export const PHONE_FRAME_ASPECT = `${frameWidth} / ${frameHeight}`;

/**
 * The same ratio as a plain number, for arithmetic in `calc()` when fitting
 * the frame to a container.
 */
export const PHONE_FRAME_ASPECT_RATIO = frameWidth / frameHeight;

/** Scale the bezel evenly on both axes and preserve the viewport aspect ratio. */
export const PHONE_PREVIEW_SCREEN_STYLE = {
  inset: `${(bezel / frameHeight) * 100}% ${(bezel / frameWidth) * 100}%`,
};

/** Style for the scaled page document inside the screen. */
export const PHONE_PREVIEW_DOCUMENT_STYLE: CSSProperties = {
  position: 'absolute',
  top: 0,
  left: 0,
  width: viewport.width,
  height: viewport.height,
  transformOrigin: 'top left',
  '--safe-top': `${safeArea.top}px`,
  '--safe-bottom': `${safeArea.bottom}px`,
} as CSSProperties;

/**
 * Cover both edges with one uniform scale. The browser can round the screen's
 * layout dimensions independently even when the aspect ratio is exact.
 */
export function scaleFor(screenWidth: number, screenHeight: number): number {
  return Math.max(screenWidth / viewport.width, screenHeight / viewport.height);
}

/**
 * Status-bar clock size, in px. The preview draws a real iPhone 14 Pro
 * status bar (59px tall, 9:41, tabular numerals), so the time keeps the
 * device's own 15px — device chrome, not app typography. Recorded as an
 * exemption to DESIGN.md's Two-Size Rule (which forbids 15px everywhere
 * else); do not reuse this value for UI text.
 */
export const PHONE_STATUS_BAR_TIME_FONT_SIZE = 15;
