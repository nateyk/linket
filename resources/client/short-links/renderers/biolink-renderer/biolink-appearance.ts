import {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {BiolinkAppearanceConfigBgConfig} from '@app/gen/schemas/biolink-appearance-config-bg-config';
import {BiolinkAppearanceConfigBtnConfig} from '@app/gen/schemas/biolink-appearance-config-btn-config';
import {BiolinkAppearanceConfigBtnConfigShadow} from '@app/gen/schemas/biolink-appearance-config-btn-config-shadow';
import {
  measureContrastRatio,
  MIN_TEXT_CONTRAST,
  resolveContrastTextColor,
  sampleGradientAverage,
} from '@common/background-selector/gradients/gradient-backgrounds';
import {cn} from '@ui/utils/cn';
import Color from 'colorjs.io';
import type {CSSProperties} from 'react';

type BiolinkThemeVariables = CSSProperties & {
  '--biolink-text': string;
  '--biolink-muted-text': string;
  '--biolink-surface': string;
  '--biolink-surface-strong': string;
  '--biolink-surface-solid': string;
  '--biolink-overlay-surface': string;
  '--biolink-dialog-inset': string;
  '--biolink-surface-muted': string;
  '--biolink-surface-edge': string;
  '--biolink-surface-filter': string;
  '--biolink-border': string;
  '--biolink-accent': string;
  '--biolink-accent-foreground': string;
  '--biolink-focus': string;
  '--biolink-interaction-accent': string;
  '--biolink-avatar-radius': string;
  '--biolink-positive'?: string;
  '--biolink-warning': string;
  // Site token remap for painted stores. Primitives that still paint with
  // dashboard tokens read these so they resolve inside the buyer world.
  '--be-foreground'?: string;
  '--be-muted-foreground'?: string;
  '--be-background'?: string;
  '--be-card'?: string;
  '--be-card-foreground'?: string;
  '--be-popover'?: string;
  '--be-popover-foreground'?: string;
  '--be-muted'?: string;
  '--be-secondary'?: string;
  '--be-secondary-foreground'?: string;
  '--be-accent'?: string;
  '--be-accent-foreground'?: string;
  '--be-border'?: string;
  '--be-input'?: string;
  '--be-primary'?: string;
  '--be-primary-foreground'?: string;
} & BiolinkRadiusVariables;

type BiolinkRadiusVariables = CSSProperties & {
  '--be-radius-button': string;
  '--be-radius-badge': string;
  '--be-radius-input': string;
  '--be-radius-card': string;
  '--be-radius-card-sm': string;
  '--be-radius-card-xs': string;
};

type BiolinkRadiusScale = {
  button: string;
  badge: string;
  input: string;
  card: string;
  cardSm: string;
  cardXs: string;
};

/**
 * The appearance editor's "Corner roundness" choice is the storefront's radius
 * dimension. One selection remaps every rounded surface of the public page so
 * cards, avatar, buttons, navigation, and badges move together in four
 * clearly distinct steps (`Square` < `Round` < `Rounder` < `Full`).
 *
 * Two rules hold the scale together:
 *
 * - **Surfaces share one radius.** `card` and `card-sm` are equal so the
 *   creator card, About panel, product/service cards, and avatar share one
 *   surface radius at each step (until `Full`, where the avatar becomes a true
 *   circle while cards hold at `32px`).
 * - **Controls & badges stay below pill until `Full`.** Buttons/navs step
 *   `0 -> 6px -> 12px -> 9999px` and compact skill/status badges step
 *   `0 -> 4px -> 8px -> 9999px` so `Rounder` reads unmistakably softer than
 *   `Round` without collapsing into `Full` capsules on shorter chips or bars.
 *
 * Unset roundness defaults to `rounded-sm` (`Round`), matching the Appearance
 * editor's default selected option so initial storefronts never mix pill controls
 * with squircle avatars.
 */
const radiusScales: Record<
  NonNullable<BiolinkAppearanceConfigBtnConfig['radius']>,
  BiolinkRadiusScale
> = {
  'rounded-none': {
    button: '0',
    badge: '0',
    input: '0',
    card: '0',
    cardSm: '0',
    cardXs: '0',
  },
  'rounded-sm': {
    button: '6px',
    badge: '4px',
    input: '6px',
    card: '8px',
    cardSm: '8px',
    cardXs: '6px',
  },
  'rounded-lg': {
    button: '12px',
    badge: '8px',
    input: '12px',
    card: '18px',
    cardSm: '18px',
    cardXs: '12px',
  },
  'rounded-full': {
    button: '9999px',
    badge: '9999px',
    input: '20px',
    card: '32px',
    cardSm: '32px',
    cardXs: '16px',
  },
};

export const biolinkControlHoverClassName =
  'transition-colors hover:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_9%,transparent)] active:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_19%,transparent)] motion-reduce:transition-none';

export const biolinkAvatarClassName =
  'overflow-hidden rounded-[var(--biolink-avatar-radius)] bg-[var(--biolink-surface-muted)] [&>[data-slot=avatar-image]]:rounded-[inherit] [&>[data-slot=avatar-fallback]]:rounded-[inherit] after:pointer-events-none after:rounded-[inherit] after:border-[var(--biolink-border)] after:mix-blend-normal dark:after:mix-blend-normal';

export const biolinkSurfaceEdgeClassName =
  'border-0 ring-1 ring-[color:var(--biolink-surface-edge,var(--biolink-border))]';

// Compose the selected shadow with Tailwind's ring so Outline keeps its edge
// when the creator adds a shadow.
export const biolinkSurfaceClassName = cn(
  'bg-[var(--biolink-surface,var(--color-background))] text-[var(--biolink-text,var(--color-foreground))] backdrop-filter-[var(--biolink-surface-filter,none)] shadow-(--biolink-surface-shadow)',
  biolinkSurfaceEdgeClassName,
);

export const biolinkBackLinkClassName = cn(
  biolinkSurfaceClassName,
  'inline-flex h-9 w-fit items-center gap-2 self-start rounded-button px-3 text-sm font-medium no-underline hover:no-underline focus-visible:no-underline transition-colors hover:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_9%,var(--biolink-overlay-surface))] hover:text-[color:var(--biolink-accent)] focus-visible:text-[color:var(--biolink-accent)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-4 focus-visible:outline-[var(--biolink-focus)] pointer-coarse:min-h-11',
);

// Portals carry the same finish as storefront cards with a readable backing.
export const biolinkDialogSurfaceClassName = cn(
  biolinkSurfaceClassName,
  'compact-scrollbar overflow-y-auto overscroll-contain bg-[var(--biolink-overlay-surface)] dark:ring-[color:var(--biolink-surface-edge)] motion-reduce:animate-none',
);

export const biolinkFormFieldClassName =
  'h-11 border-[var(--biolink-border)] bg-transparent text-[var(--biolink-text)] placeholder:text-[var(--biolink-muted-text)] hover:border-[var(--biolink-muted-text)] focus-visible:outline-[var(--biolink-focus)] dark:bg-transparent';

export const biolinkDialogCloseClassName = cn(
  biolinkControlHoverClassName,
  'size-9 rounded-button text-[var(--biolink-text)] focus-visible:outline-[var(--biolink-focus)] pointer-coarse:size-11',
);

// Fixed actions sit above scrolling content, and use the same readable backing as dialogs.
export const biolinkActionBarSurfaceClassName =
  'border-t border-[var(--biolink-surface-edge,var(--biolink-border))] bg-[var(--biolink-overlay-surface)] backdrop-filter-[var(--biolink-surface-filter,none)] shadow-(--biolink-surface-shadow)';

/**
 * Segmented tabs for the creator profile (Products, Services, About).
 * The outer track uses `rounded-card` so it stays
 * concentric with the `rounded-button` active pill and tabs across all four
 * Corner roundness steps (`Square` 0/0, `Round` 8/6, `Rounder` 18/12,
 * `Full` 32/pill); active fill/label/shadow follow the selected Style.
 *
 * Soft / Strong / Hard shadows need inset room inside the track — the same
 * soft-pop offset the Appearance button preview uses — otherwise the cast
 * bleeds past a 4px pad and reads clipped against the page. The inset stays
 * symmetric so the active pill sits centred rather than hugging the top-left.
 */
export function resolveBiolinkSegmentedTabsAppearance(
  appearance?: BiolinkAppearanceConfig | null,
): {
  listClassName: string;
  indicatorClassName: string;
  tabClassName: string;
  style: CSSProperties;
} {
  const button = resolveBiolinkButtonAppearance(appearance);
  const {
    boxShadow = '',
    backdropFilter = 'none',
    ...buttonVars
  } = button.style as CSSProperties & {
    boxShadow?: string;
    backdropFilter?: string;
  };
  const hasPopShadow = Boolean(boxShadow);

  return {
    listClassName: cn(
      // Must beat Tabs.List's `group-data-horizontal/tabs:h-9` — plain `h-auto`
      // does not conflict with that variant in twMerge, and a fixed 36px height
      // crushes the soft-pop inset padding below.
      biolinkSurfaceClassName,
      'h-auto max-w-full justify-start gap-1 overflow-visible rounded-card text-[var(--biolink-muted-text)] group-data-horizontal/tabs:h-auto',
      // p-2 (8px) contains the Strong/Hard cast (≤7px) on every side — the
      // previous pe-3/pb-3 inset the pill toward the top-left. No-shadow keeps
      // the tighter p-1.
      hasPopShadow ? 'p-2' : 'p-1',
    ),
    indicatorClassName:
      'rounded-button border border-[var(--biolink-button-border)] [background:var(--biolink-button-background)]! [box-shadow:var(--biolink-tab-active-shadow,none)] [backdrop-filter:var(--biolink-tab-active-filter,none)]',
    tabClassName:
      'flex-none rounded-button px-4 py-2 text-sm font-medium text-[var(--biolink-text)] not-data-active:hover:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_9%,transparent)] not-data-active:active:bg-[color-mix(in_srgb,var(--biolink-interaction-accent)_19%,transparent)] data-active:text-[var(--biolink-button-text)]! data-active:hover:[background:var(--biolink-button-hover)] data-active:active:[background:var(--biolink-button-pressed)] focus-visible:outline-[var(--biolink-button-focus)] pointer-coarse:min-h-11 motion-reduce:transition-none',
    style: {
      ...buttonVars,
      '--biolink-tab-active-shadow': boxShadow || 'none',
      '--biolink-tab-active-filter': backdropFilter,
    } as CSSProperties,
  };
}

export function resolveBiolinkRadiusVariables(
  appearance?: BiolinkAppearanceConfig | null,
): BiolinkRadiusVariables {
  const setting = appearance?.btnConfig?.radius ?? 'rounded-sm';
  const scale = radiusScales[setting] ?? radiusScales['rounded-sm'];

  return {
    '--be-radius-button': scale.button,
    '--be-radius-badge': scale.badge,
    '--be-radius-input': scale.input,
    '--be-radius-card': scale.card,
    '--be-radius-card-sm': scale.cardSm,
    '--be-radius-card-xs': scale.cardXs,
  };
}

type BiolinkButtonVariables = CSSProperties & {
  '--biolink-button-background': string;
  '--biolink-button-hover': string;
  '--biolink-button-pressed': string;
  '--biolink-button-border': string;
  '--biolink-button-text': string;
  '--biolink-button-focus': string;
};

export interface ResolvedBiolinkButtonAppearance {
  className: string;
  radius: NonNullable<BiolinkAppearanceConfigBtnConfig['radius']>;
  style: CSSProperties;
}

const availableShadows: Record<BiolinkAppearanceConfigBtnConfigShadow, string> =
  {
    none: '',
    soft: 'rgb(0 0 0 / 20%) 0.2rem 0.2rem 0.4rem 0px',
    strong: 'rgb(0 0 0 / 30%) 0.3rem 0.3rem 0.4rem 0px',
    hard: 'rgb(0 0 0 / 75%) 0.3rem 0.4rem 0px',
  };

export function resolveBiolinkButtonAppearance(
  appearance?: BiolinkAppearanceConfig | null,
): ResolvedBiolinkButtonAppearance {
  const variant = appearance?.btnConfig?.variant ?? 'solid';
  const radius = appearance?.btnConfig?.radius ?? 'rounded-sm';
  const shadow = appearance?.btnConfig?.shadow ?? 'none';
  const buttonColor = appearance?.btnConfig?.color;
  const buttonTextColor = appearance?.btnConfig?.textColor;
  const parsedButtonText = buttonTextColor ? parseColor(buttonTextColor) : null;

  // The painted page behind the buttons. Every field is null on a default
  // appearance, where the theme tokens below stay in charge: the default
  // primary pair is scheme-correct by design in both color schemes.
  const background = resolveBackgroundContext(appearance?.bgConfig);
  const seats = [background.surface, background.sample].filter(
    (seat): seat is Color => seat !== null,
  );

  // Face fill for solid, wash tint for glass, stroke for outline.
  let face: string;
  // Label color.
  let label: string;
  // Focus ring color.
  let focus: string;

  if (variant === 'outline') {
    // Transparent face: the stroke must read on the surface it sits on — the
    // card face first, the raw background second — so an unset stroke derives
    // black/white from those seats instead of a scheme-dependent primary that
    // fails on black cards and dark gradients.
    face =
      buttonColor ??
      buttonTextColor ??
      (seats.length > 0
        ? strongestAgainstSeats(seats)
        : 'var(--color-primary)');
    label =
      buttonTextColor ??
      (isCssVariable(face) ||
      seats.length === 0 ||
      passesAgainstSeats(face, seats)
        ? face
        : strongestAgainstSeats(seats));
    focus = face;
  } else if (variant === 'glass') {
    // Translucent face over the page: tint from the explicit color, the label
    // color, or the page foreground; the label derives from the tinted face so
    // it never defaults to near-white text on a whitish face.
    face =
      buttonColor ??
      buttonTextColor ??
      background.foreground ??
      'rgb(255 255 255)';
    const tintedFace = resolveGlassFace(face, background.sample);
    label =
      buttonTextColor ??
      (tintedFace
        ? resolveContrastTextColor(tintedFace)
        : 'var(--color-foreground)');
    focus = label;
  } else {
    // Solid: a set fill gets a derived label (a white fill with the default
    // white text is 1.03:1 today) and a set label gets a derived fill; unset
    // sides echo the page foreground so the pair stays concrete — identical in
    // both OS color schemes — whenever a custom background is painted.
    face =
      buttonColor ??
      (parsedButtonText && buttonTextColor
        ? resolveContrastTextColor(buttonTextColor)
        : (background.foreground ?? 'var(--color-primary)'));
    const parsedFace = parseColor(face);
    label =
      buttonTextColor ??
      (parsedFace
        ? resolveContrastTextColor(face)
        : 'var(--color-primary-foreground)');
    focus = face;
  }

  focus = resolveButtonFocusColor(focus, background);

  const backgrounds =
    variant === 'glass'
      ? {
          base: `linear-gradient(180deg, rgb(255 255 255 / 10%) 0%, transparent 100%), color-mix(in srgb, ${face} 10%, transparent)`,
          hover: `linear-gradient(180deg, rgb(255 255 255 / 14%) 0%, transparent 100%), color-mix(in srgb, ${face} 18%, transparent)`,
          pressed: `linear-gradient(180deg, rgb(255 255 255 / 8%) 0%, transparent 100%), color-mix(in srgb, ${face} 24%, transparent)`,
        }
      : variant === 'outline'
        ? {
            base: 'transparent',
            hover: `color-mix(in srgb, ${face} 10%, transparent)`,
            pressed: `color-mix(in srgb, ${face} 16%, transparent)`,
          }
        : {
            base: face,
            hover: `color-mix(in srgb, ${face} 88%, ${label})`,
            pressed: `color-mix(in srgb, ${face} 80%, ${label})`,
          };

  const style: BiolinkButtonVariables = {
    '--biolink-button-background': backgrounds.base,
    '--biolink-button-hover': backgrounds.hover,
    '--biolink-button-pressed': backgrounds.pressed,
    '--biolink-button-border':
      variant === 'glass'
        ? `color-mix(in srgb, ${label} 18%, transparent)`
        : face,
    '--biolink-button-text': label,
    '--biolink-button-focus': focus,
    boxShadow: availableShadows[shadow],
    backdropFilter:
      variant === 'glass'
        ? 'blur(20px) brightness(1.1) contrast(0.9)'
        : undefined,
  };

  return {
    radius,
    // Round through --be-radius-button (remapped on the page root from the
    // Appearance knob). Applying the setting utility class (rounded-sm|lg|…)
    // would bypass that remap and disagree with every other surface.
    className: cn(
      'rounded-button border border-[var(--biolink-button-border)]! text-[var(--biolink-button-text)]! transition-button duration-200 [background:var(--biolink-button-background)]! hover:[background:var(--biolink-button-hover)]! focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--biolink-button-focus)]! active:[background:var(--biolink-button-pressed)]! data-pressed:[background:var(--biolink-button-pressed)]!',
    ),
    style,
  };
}

/**
 * Radius classes for surfaces that carry content (the creator card, its cover
 * and avatar, the About panel) as opposed to controls.
 */
export type BiolinkContainerRadius =
  | 'rounded-none'
  | 'rounded-card-sm'
  | 'rounded-card'
  | 'rounded-4xl';

export interface ResolvedBiolinkContainerRadius {
  /** Pass to `cn()` on the card shell, its cover and the About panel. */
  className: BiolinkContainerRadius;
  /**
   * Pass to `cn()` on media framed by a card — the profile avatar. Tracks
   * `className` everywhere except Full, where framed media earns a true circle
   * and only the shell has to hold back.
   */
  avatarClassName: BiolinkContainerRadius | 'rounded-full';
  /** Raw CSS length, for surfaces that can't take a class (crop frames). */
  value: string;
  /** Raw CSS length matching `avatarClassName` — the avatar's crop frame. */
  avatarValue: string;
}

/**
 * The creator's "Corner roundness" choice, read at the container scale. One
 * setting drives every corner, but the same four options have to grow with the
 * surface: `rounded-sm` is a soft button and a sharp card, so containers step
 * up to the core UI radius tokens instead of the control-scale values.
 *
 * "Full" deliberately stops at `rounded-4xl` for the shell. A shell is a tall
 * box, so a capsule radius resolves to half its width — roughly 180px — and the
 * arc would sweep through the socials and branding rows and clip them off the
 * `overflow-hidden` card. Full spends its roundness on the avatar and the
 * controls instead, where a capsule is the point.
 */
const containerRadiusForSetting: Record<
  NonNullable<BiolinkAppearanceConfigBtnConfig['radius']>,
  BiolinkContainerRadius
> = {
  'rounded-none': 'rounded-none',
  'rounded-sm': 'rounded-card-sm',
  'rounded-lg': 'rounded-card',
  'rounded-full': 'rounded-4xl',
};

const avatarRadiusForSetting: Record<
  NonNullable<BiolinkAppearanceConfigBtnConfig['radius']>,
  ResolvedBiolinkContainerRadius['avatarClassName']
> = {
  ...containerRadiusForSetting,
  'rounded-full': 'rounded-full',
};

/**
 * Raw length each container class resolves to *inside* the page.
 *
 * The card tokens can't be handed out as `var(--radius-card*)`: the page
 * remaps `--be-radius-*` for the chosen roundness, while the crop dialog is
 * portalled into the dashboard, where the same token resolves to the
 * dashboard's own radius. So the token classes read their length from the very
 * scale the page remaps with, and the two classes that don't go through
 * `--be-radius-*` keep their token (same document, same value).
 */
const containerRadiusLength: Record<
  BiolinkContainerRadius | 'rounded-full',
  (radius: BiolinkRadiusVariables) => string
> = {
  'rounded-none': () => '0px',
  'rounded-card-sm': radius => radius['--be-radius-card-sm'],
  'rounded-card': radius => radius['--be-radius-card'],
  'rounded-4xl': () => 'var(--radius-4xl)',
  'rounded-full': () => '9999px',
};

/**
 * Container radius for a profile surface. Falls back to `rounded-sm` (`Round`)
 * when the creator hasn't picked a roundness, matching the Appearance editor
 * default and keeping cards, avatar, buttons, and badges aligned.
 */
export function resolveBiolinkContainerRadius(
  appearance?: BiolinkAppearanceConfig | null,
): ResolvedBiolinkContainerRadius {
  const setting = appearance?.btnConfig?.radius ?? 'rounded-sm';
  const className = containerRadiusForSetting[setting] ?? 'rounded-card-sm';
  const avatarClassName = avatarRadiusForSetting[setting] ?? className;
  const radius = resolveBiolinkRadiusVariables(appearance);

  return {
    className,
    avatarClassName,
    value: containerRadiusLength[className](radius),
    avatarValue: containerRadiusLength[avatarClassName](radius),
  };
}

export function resolveBiolinkThemeVariables(
  appearance?: BiolinkAppearanceConfig | null,
): BiolinkThemeVariables {
  const radius = resolveBiolinkRadiusVariables(appearance);
  const background = resolveBackgroundContext(appearance?.bgConfig);
  const avatarRadius = resolveBiolinkContainerRadius(appearance).avatarValue;
  const interactionAccent = resolveInteractionAccent(
    appearance?.btnConfig?.color,
    background,
  );

  if (!background.foreground || !background.foregroundColor) {
    return {
      ...radius,
      '--biolink-text': 'var(--color-foreground)',
      '--biolink-muted-text': 'var(--color-muted-foreground)',
      ...resolveBiolinkSurfaceVariables(
        appearance,
        background,
        'var(--color-background)',
        84,
      ),
      '--biolink-surface-strong':
        'color-mix(in srgb, var(--color-background) 94%, transparent)',
      '--biolink-surface-solid': 'var(--color-background)',
      '--biolink-overlay-surface':
        appearance?.btnConfig?.variant === 'glass'
          ? 'color-mix(in srgb, var(--color-background) 96%, transparent)'
          : 'var(--color-background)',
      '--biolink-dialog-inset':
        'color-mix(in srgb, var(--biolink-text) 5%, transparent)',
      '--biolink-surface-muted':
        'color-mix(in srgb, var(--color-muted) 82%, transparent)',
      '--biolink-border':
        'color-mix(in srgb, var(--color-foreground) 12%, transparent)',
      // Unpainted stores stay on the theme pair, exactly as consumers find it
      // in their own `var(--biolink-accent, var(--color-primary))` fallbacks.
      '--biolink-accent': 'var(--color-primary)',
      '--biolink-accent-foreground': 'var(--color-primary-foreground)',
      '--biolink-focus': 'var(--be-primary)',
      '--biolink-interaction-accent': interactionAccent,
      '--biolink-avatar-radius': avatarRadius,
      '--biolink-positive': 'var(--color-positive)',
      '--biolink-warning': 'var(--color-warning)',
    };
  }

  const surfaceColor = chooseHighestContrastSurface(background.foregroundColor);
  const surfaceBase = surfaceColor.toString({format: 'hex'});
  const mutedText = resolveMutedTextColor(
    background.foregroundColor,
    surfaceColor,
  );
  const accent = resolveAccentPair(surfaceColor);
  const overlay = resolveOverlaySurfaces(
    surfaceColor,
    background.sample,
    background.foregroundColor,
    new Color(mutedText),
    appearance?.btnConfig?.variant === 'glass',
  );

  return {
    ...radius,
    '--biolink-text': background.foreground,
    '--biolink-muted-text': mutedText,
    ...resolveBiolinkSurfaceVariables(
      appearance,
      background,
      surfaceBase,
      paintedSurfaceOpacity * 100,
    ),
    '--biolink-surface-strong': `color-mix(in srgb, ${surfaceBase} 88%, transparent)`,
    '--biolink-surface-solid': surfaceBase,
    ...overlay,
    '--biolink-surface-muted': `color-mix(in srgb, ${surfaceBase} 58%, transparent)`,
    '--biolink-border': `color-mix(in srgb, ${background.foreground} 18%, transparent)`,
    '--biolink-accent': accent.accent,
    '--biolink-accent-foreground': accent.accentForeground,
    '--biolink-focus': accent.focus,
    '--biolink-interaction-accent': interactionAccent,
    '--biolink-avatar-radius': avatarRadius,
    '--biolink-positive': isLightSurface(surfaceColor)
      ? 'oklch(0.49 0.192 149.58)'
      : 'oklch(0.7227 0.192 149.58)',
    // Ratings must follow the painted storefront rather than OS dark mode.
    '--biolink-warning': isLightSurface(surfaceColor)
      ? 'oklch(0.53 0.152 70.88)'
      : 'oklch(0.7785 0.152 70.88)',
    // Claim the whole site token set for the painted store: primitives that
    // still paint with dashboard tokens (outline buttons, accordion
    // chevrons, badges, hover washes) would otherwise flip under a dark OS
    // scheme while the store keeps its painted surface, ghosting their
    // labels out on the seller card. Everything inside resolves in-world
    // instead. Destructive stays site-owned (visibility is scheme-safe),
    // and the unpainted branch above needs no remap — its storefront sits
    // directly on the site theme, so the tokens stay coherent there.
    '--be-foreground': 'var(--biolink-text)',
    '--be-muted-foreground': 'var(--biolink-muted-text)',
    '--be-background': 'var(--biolink-surface-strong)',
    '--be-card': 'var(--biolink-surface-strong)',
    '--be-card-foreground': 'var(--biolink-text)',
    '--be-popover': 'var(--biolink-surface-strong)',
    '--be-popover-foreground': 'var(--biolink-text)',
    '--be-muted': 'var(--biolink-surface-muted)',
    '--be-secondary': 'var(--biolink-surface-muted)',
    '--be-secondary-foreground': 'var(--biolink-text)',
    '--be-accent': 'var(--biolink-surface-muted)',
    '--be-accent-foreground': 'var(--biolink-text)',
    '--be-border': 'var(--biolink-border)',
    '--be-input': 'var(--biolink-border)',
    '--be-primary': 'var(--biolink-accent)',
    '--be-primary-foreground': 'var(--biolink-accent-foreground)',
  };
}

function resolveOverlaySurfaces(
  surface: Color,
  sample: Color | null,
  foreground: Color,
  mutedText: Color,
  glass: boolean,
) {
  const tint = sample ? surface.mix(sample, 0.12, {space: 'srgb'}) : surface;
  const base = contrastRatio(mutedText, tint) >= MIN_TEXT_CONTRAST ? tint : surface;
  // Check the weakest backing before keeping the glass treatment on a modal.
  const backing = new Color(isLightSurface(base) ? 'black' : 'white');
  const blended = base.mix(backing, 0.04, {space: 'srgb'});
  const canUseGlass = glass && contrastRatio(mutedText, blended) >= MIN_TEXT_CONTRAST;
  const inset = (canUseGlass ? blended : base).mix(foreground, 0.05, {space: 'srgb'});
  const color = base.toString({format: 'hex'});

  return {
    '--biolink-overlay-surface': canUseGlass
      ? `color-mix(in srgb, ${color} 96%, transparent)`
      : color,
    '--biolink-dialog-inset':
      contrastRatio(mutedText, inset) >= MIN_TEXT_CONTRAST
        ? 'color-mix(in srgb, var(--biolink-text) 5%, transparent)'
        : 'transparent',
  };
}

function resolveBiolinkSurfaceVariables(
  appearance: BiolinkAppearanceConfig | null | undefined,
  {foregroundColor, sample}: BiolinkBackgroundContext,
  base: string,
  opacity: number,
) {
  const variant = appearance?.btnConfig?.variant ?? 'solid';
  const glass = variant === 'glass';
  const outline = variant === 'outline';
  const wash = `color-mix(in srgb, ${base} ${opacity}%, transparent)`;
  // Images have no reliable per-pixel foreground contrast. Use the same
  // readable wash as Glass, with a clearer edge and no backdrop filter.
  const outlineNeedsWash =
    appearance?.bgConfig?.backgroundImage?.trimStart().startsWith('url(') ||
    (foregroundColor &&
      sample &&
      contrastRatio(foregroundColor, sample) < MIN_TEXT_CONTRAST);

  return {
    '--biolink-surface':
      glass || (outline && outlineNeedsWash) ? wash : outline ? 'transparent' : base,
    '--biolink-surface-edge': outline
      ? 'color-mix(in srgb, var(--biolink-text) 55%, transparent)'
      : 'var(--biolink-border)',
    '--biolink-surface-filter': glass ? 'blur(24px) saturate(1.5)' : 'none',
  };
}

/**
 * Shared Appearance context for the public storefront, product/course and
 * service pages, plus their portaled checkout and inquiry dialogs.
 * Dashboard styling is deliberately unaffected.
 */
export function resolveBiolinkPublicAppearanceStyle(
  appearance?: BiolinkAppearanceConfig | null,
): BiolinkThemeVariables & {'--biolink-surface-shadow': string} {
  return {
    ...resolveBiolinkThemeVariables(appearance),
    color: 'var(--biolink-text)',
    fontFamily: appearance?.fontConfig?.family,
    '--biolink-surface-shadow':
      availableShadows[appearance?.btnConfig?.shadow ?? 'none'] ||
      '0 0 transparent',
  };
}

/**
 * Choose a logo from the effective foreground after background contrast
 * correction. Preserve the site's theme fallback for unpainted storefronts.
 */
export function shouldUseLightBiolinkLogo(
  appearance: BiolinkAppearanceConfig | null | undefined,
  fallback: boolean,
): boolean {
  const foreground = resolveBackgroundContext(
    appearance?.bgConfig,
  ).foregroundColor;
  return foreground ? isLightSurface(foreground) : fallback;
}

/**
 * The file's single darkness test — sRGB relative luminance above 0.5 —
 * shared by the logo choice and the accent derivation so the surface and the
 * pair drawn on it can never disagree about which one is "light".
 */
function isLightSurface(color: Color): boolean {
  return color.luminance > 0.5;
}

function parseColor(color: string): Color | null {
  try {
    return new Color(color).to('srgb');
  } catch {
    return null;
  }
}

function chooseHighestContrastSurface(foreground: Color): Color {
  const black = new Color('black');
  const white = new Color('white');

  return contrastRatio(foreground, black) >= contrastRatio(foreground, white)
    ? black
    : white;
}

function resolveMutedTextColor(foreground: Color, surface: Color): string {
  const foregroundCoordinates = foreground.to('srgb').coords as number[];
  const surfaceCoordinates = surface.to('srgb').coords as number[];

  for (const foregroundWeight of [0.88, 0.92, 0.96, 1]) {
    const mixedCoords = foregroundCoordinates.map(
      (channel, index) =>
        channel * foregroundWeight +
        (surfaceCoordinates[index] as number) * (1 - foregroundWeight),
    ) as [number, number, number];
    const mixed = new Color('srgb', mixedCoords);

    if (contrastRatio(mixed, surface) >= 4.5) {
      return mixed.toString({format: 'hex'});
    }
  }

  return foreground.toString({format: 'hex'});
}

function contrastRatio(first: Color, second: Color): number {
  const lighter = Math.max(first.luminance, second.luminance);
  const darker = Math.min(first.luminance, second.luminance);

  return (lighter + 0.05) / (darker + 0.05);
}

interface BiolinkAccentPair {
  /** Accent text / link color on the chosen surface. */
  accent: string;
  /** Label on a solid accent fill. */
  accentForeground: string;
  /** Focus ring drawn on the chosen surface. */
  focus: string;
}

/**
 * Painted panels can have a different surface from the active site theme, so
 * the scheme-dependent primary token cannot guarantee contrast here. Use the
 * corresponding default brand pair for the actual black or white panel surface.
 */
function resolveAccentPair(surface: Color): BiolinkAccentPair {
  if (isLightSurface(surface)) {
    return {
      accent: '#2563EB',
      accentForeground: '#FFFFFF',
      focus: '#2563EB',
    };
  }

  return {
    accent: '#60A5FA',
    accentForeground: '#0A0A0A',
    focus: '#60A5FA',
  };
}

interface BiolinkBackgroundContext {
  /**
   * Concrete page foreground: the explicit `bgConfig.color`, or black/white
   * derived from the painted background's luminance when the explicit color
   * is absent, unusable, or stale-carried onto a gradient/image it fails on.
   * Null on a default appearance, where theme tokens stay in charge.
   */
  foreground: string | null;
  foregroundColor: Color | null;
  /** Card-surface sample once the foreground is known, else null. */
  surface: Color | null;
  /**
   * Raw painted-background sample — gradient stop average, solid color, or an
   * image's `backgroundColor` fallback — else null when unknowable.
   */
  sample: Color | null;
}

/**
 * The systemic fix: appearance resolution finally reads the background it
 * paints on. Samples the effective background (`backgroundImage` gradient
 * average first, `backgroundColor` fallback) and derives a concrete
 * foreground from its luminance whenever the effective one contrasts the face
 * below {@link MIN_TEXT_CONTRAST} — absent or stale-carried alike. Explicit
 * colors that already pass, white on dark faces included, come back untouched;
 * solid backgrounds keep today's verbatim behavior.
 */
function resolveBackgroundContext(
  bgConfig?: (BiolinkAppearanceConfigBgConfig & {patternFrontColor?: string}) | null,
): BiolinkBackgroundContext {
  let sample: Color | null = null;
  if (bgConfig?.backgroundImage) {
    const average = sampleGradientAverage(bgConfig.backgroundImage);
    sample = average ? parseColor(average) : null;
  }
  if (!sample && bgConfig?.backgroundColor) {
    const back = parseColor(bgConfig.backgroundColor);
    const patternFront = bgConfig.patternFrontColor
      ? parseColor(bgConfig.patternFrontColor)
      : null;
    if (back && patternFront) {
      // Blend pattern foreground over base color using its alpha channel so
      // high-contrast pattern presets derive readable text & card surfaces.
      const frontAlpha = Math.max(0, Math.min(1, patternFront.alpha ?? 1));
      const effectiveMix = frontAlpha * 0.5;
      sample = patternFront.mix(back, 1 - effectiveMix, {space: 'srgb'});
    } else {
      sample = back;
    }
  }

  const explicitColor = bgConfig?.color || null;
  const parsedExplicit = explicitColor ? parseColor(explicitColor) : null;

  let foreground: string | null = null;
  let foregroundColor: Color | null = null;
  if (parsedExplicit && explicitColor) {
    if (bgConfig?.backgroundImage && sample) {
      const sampleHex = sample.toString({format: 'hex'});
      const ratio = measureContrastRatio(explicitColor, sampleHex);
      if (ratio !== null && ratio < MIN_TEXT_CONTRAST) {
        foreground = resolveContrastTextColor(sampleHex);
        foregroundColor = parseColor(foreground);
      } else {
        foreground = explicitColor;
        foregroundColor = parsedExplicit;
      }
    } else {
      foreground = explicitColor;
      foregroundColor = parsedExplicit;
    }
  } else if (!parsedExplicit && sample) {
    foreground = resolveContrastTextColor(sample.toString({format: 'hex'}));
    foregroundColor = parseColor(foreground);
  }

  return {
    foreground,
    foregroundColor,
    surface:
      foregroundColor != null
        ? chooseHighestContrastSurface(foregroundColor)
        : null,
    sample,
  };
}

/**
 * Black or white, whichever reads best across every seat a transparent-face
 * button can sit on (card face, raw background). Maximizes the worst seat, so
 * the stroke never inherits a scheme-dependent default that vanishes on one.
 */
function strongestAgainstSeats(seats: Color[]): '#000000' | '#ffffff' {
  const black = new Color('black');
  const white = new Color('white');
  const worstSeat = (candidate: Color) =>
    Math.min(...seats.map(seat => contrastRatio(candidate, seat)));

  return worstSeat(white) >= worstSeat(black) ? '#ffffff' : '#000000';
}

// The outline is offset from the CTA, so contrast is measured against the
// surrounding page and translucent card, not the button fill.
const paintedSurfaceOpacity = 0.78;
const minFocusContrast = 3;

function resolveButtonFocusColor(
  preferred: string,
  background: BiolinkBackgroundContext,
): string {
  const {surface, sample} = background;
  if (!surface) {
    return preferred;
  }

  const [red, green, blue] = surface.to('srgb').coords as [
    number,
    number,
    number,
  ];
  const panelSeats = [0, 1].map(backing =>
    new Color('srgb', [
      red * paintedSurfaceOpacity + backing * (1 - paintedSurfaceOpacity),
      green * paintedSurfaceOpacity + backing * (1 - paintedSurfaceOpacity),
      blue * paintedSurfaceOpacity + backing * (1 - paintedSurfaceOpacity),
    ]),
  );
  const seats = sample ? [...panelSeats, sample] : panelSeats;
  const candidate = parseColor(preferred);
  if (
    candidate &&
    candidate.alpha === 1 &&
    seats.every(seat => contrastRatio(candidate, seat) >= minFocusContrast)
  ) {
    return preferred;
  }

  return strongestAgainstSeats(seats);
}

function resolveInteractionAccent(
  color: string | undefined,
  background: BiolinkBackgroundContext,
): string {
  const fallback = 'var(--biolink-accent)';
  if (!color) return fallback;
  if (background.surface) return resolveButtonFocusColor(color, background);

  // A button color may be set on a storefront that uses the site background.
  // Resolve each color scheme independently before painting secondary controls.
  const preferred = parseColor(color);
  if (!preferred || preferred.alpha !== 1) return fallback;
  const onLight =
    contrastRatio(preferred, new Color('#f5f5f5')) >= minFocusContrast
      ? color
      : fallback;
  const onDark =
    contrastRatio(preferred, new Color('#171717')) >= minFocusContrast
      ? color
      : fallback;
  return `light-dark(${onLight}, ${onDark})`;
}

function passesAgainstSeats(color: string, seats: Color[]): boolean {
  const parsed = parseColor(color);
  if (!parsed) {
    return false;
  }

  return seats.every(seat => contrastRatio(parsed, seat) >= MIN_TEXT_CONTRAST);
}

/**
 * Approximates the rendered glass face for label derivation: a 10% tint wash
 * plus the white sheen gradient (averaged at ~5%) over the page background.
 * Null when the background is unknowable and the caller must fall back to a
 * theme-aware token instead.
 */
function resolveGlassFace(
  tint: string,
  background: Color | null,
): string | null {
  if (!background) {
    return null;
  }

  const tintColor = parseColor(tint) ?? new Color('white');
  const wash = tintColor.mix(background, 0.9, {space: 'srgb'});
  return new Color('white')
    .mix(wash, 0.95, {space: 'srgb'})
    .toString({format: 'hex'});
}

function isCssVariable(value: string): boolean {
  return value.trimStart().startsWith('var(');
}
