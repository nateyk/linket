import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';
import {BiolinkAppearanceConfig} from '@app/gen/schemas/biolink-appearance-config';
import {BiolinkAppearanceConfigBtnConfig} from '@app/gen/schemas/biolink-appearance-config-btn-config';
import {
  deriveGradientTextColor,
  GradientBackgrounds,
  measureContrastRatio,
  MIN_TEXT_CONTRAST,
  sampleGradientAverage,
} from '@common/background-selector/gradients/gradient-backgrounds';
import {
  BiolinkContainerRadius,
  biolinkAvatarClassName,
  biolinkSurfaceClassName,
  biolinkSurfaceEdgeClassName,
  ResolvedBiolinkButtonAppearance,
  resolveBiolinkButtonAppearance,
  resolveBiolinkContainerRadius,
  resolveBiolinkPublicAppearanceStyle,
  resolveBiolinkRadiusVariables,
  resolveBiolinkSegmentedTabsAppearance,
  resolveBiolinkThemeVariables,
} from './biolink-appearance';

type RadiusSetting = NonNullable<BiolinkAppearanceConfigBtnConfig['radius']>;

const radiusSettings: RadiusSetting[] = [
  'rounded-none',
  'rounded-sm',
  'rounded-lg',
  'rounded-full',
];

function readSource(file: string): string {
  return fs.readFileSync(
    path.resolve(
      'resources/client/short-links/renderers/biolink-renderer',
      file,
    ),
    'utf8',
  );
}

describe('corner roundness radius variables', () => {
  const defaultVariables = {
    '--be-radius-button': '6px',
    '--be-radius-badge': '4px',
    '--be-radius-input': '6px',
    '--be-radius-card': '8px',
    '--be-radius-card-sm': '8px',
    '--be-radius-card-xs': '6px',
  };

  test('defaults unset roundness to Round so storefronts match the Appearance editor default', () => {
    expect(resolveBiolinkRadiusVariables(null)).toEqual(defaultVariables);
    expect(resolveBiolinkRadiusVariables(undefined)).toEqual(defaultVariables);
    expect(resolveBiolinkRadiusVariables({btnConfig: {}})).toEqual(
      defaultVariables,
    );
  });

  test('steps controls, badges, fields and surfaces through one clearly distinct scale', () => {
    const cases: Record<RadiusSetting, Record<string, string>> = {
      'rounded-none': {
        '--be-radius-button': '0',
        '--be-radius-badge': '0',
        '--be-radius-input': '0',
        '--be-radius-card': '0',
        '--be-radius-card-sm': '0',
        '--be-radius-card-xs': '0',
      },
      'rounded-sm': {
        '--be-radius-button': '6px',
        '--be-radius-badge': '4px',
        '--be-radius-input': '6px',
        '--be-radius-card': '8px',
        '--be-radius-card-sm': '8px',
        '--be-radius-card-xs': '6px',
      },
      'rounded-lg': {
        '--be-radius-button': '12px',
        '--be-radius-badge': '8px',
        '--be-radius-input': '12px',
        '--be-radius-card': '18px',
        '--be-radius-card-sm': '18px',
        '--be-radius-card-xs': '12px',
      },
      'rounded-full': {
        '--be-radius-button': '9999px',
        '--be-radius-badge': '9999px',
        '--be-radius-input': '20px',
        '--be-radius-card': '32px',
        '--be-radius-card-sm': '32px',
        '--be-radius-card-xs': '16px',
      },
    };

    for (const setting of radiusSettings) {
      expect(
        resolveBiolinkRadiusVariables({btnConfig: {radius: setting}}),
      ).toEqual(cases[setting]);
    }
  });

  test('gives every surface token one radius, whichever one a component reaches for', () => {
    for (const setting of radiusSettings) {
      const variables = resolveBiolinkRadiusVariables({
        btnConfig: {radius: setting},
      });
      expect(variables['--be-radius-card']).toBe(
        variables['--be-radius-card-sm'],
      );
    }
  });

  test('renders Round containers at the admin Round card radius', () => {
    const round = resolveBiolinkRadiusVariables({
      btnConfig: {radius: 'rounded-sm'},
    });
    expect(round['--be-radius-card']).toBe('8px');
    expect(round['--be-radius-card-sm']).toBe('8px');

    const container = resolveBiolinkContainerRadius({
      btnConfig: {radius: 'rounded-sm'},
    });
    expect(container.value).toBe('8px');
    expect(container.avatarValue).toBe('8px');
  });

  test('keeps Square, Round, Rounder and Full noticeably separated across buttons, badges and cards', () => {
    const vars = radiusSettings.map(setting =>
      resolveBiolinkRadiusVariables({btnConfig: {radius: setting}}),
    );
    const px = (value: string) => parseInt(value, 10);

    // Every step strictly increases without collapsing Round -> Rounder or Rounder -> Full.
    for (const key of [
      '--be-radius-button',
      '--be-radius-badge',
      '--be-radius-card',
    ] as const) {
      expect(px(vars[0][key])).toBe(0);
      expect(px(vars[1][key])).toBeGreaterThan(px(vars[0][key]));
      expect(px(vars[2][key])).toBeGreaterThanOrEqual(px(vars[1][key]) * 2);
      expect(px(vars[3][key])).toBeGreaterThan(px(vars[2][key]));
    }
    // Rounder stays well short of Full capsule/card radii so Rounder and Full stay distinct.
    expect(px(vars[2]['--be-radius-button'])).toBeLessThanOrEqual(12);
    expect(px(vars[2]['--be-radius-badge'])).toBeLessThanOrEqual(8);
    expect(px(vars[3]['--be-radius-card']) - px(vars[2]['--be-radius-card'])).toBeGreaterThanOrEqual(12);
  });

  test('ships with the theme variables the public page root applies', () => {
    expect(
      resolveBiolinkThemeVariables({btnConfig: {radius: 'rounded-lg'}}),
    ).toMatchObject({'--be-radius-card': '18px'});
    expect(resolveBiolinkThemeVariables(null)).toMatchObject(defaultVariables);
    // An unparseable background color falls back to the defaults, radius in tow.
    expect(
      resolveBiolinkThemeVariables({
        bgConfig: {color: 'definitely-not-a-color'},
        btnConfig: {radius: 'rounded-lg'},
      }),
    ).toMatchObject({'--be-radius-card': '18px'});
  });

  test('painted stores claim the site token set; unpainted ones need nothing', () => {
    // Inside a painted store every dashboard-token primitive (outline
    // buttons, accordion chevrons, hover washes) must resolve from the
    // store's own surface, or it flips under a dark OS scheme and ghosts
    // out on the painted card faces.
    const painted = resolveBiolinkThemeVariables({
      bgConfig: {backgroundImage: DARK_GRADIENT, color: '#ffffff'},
    });
    expect(painted['--be-foreground']).toBe('var(--biolink-text)');
    expect(painted['--be-muted-foreground']).toBe('var(--biolink-muted-text)');
    expect(painted['--be-border']).toBe('var(--biolink-border)');
    expect(painted['--be-accent']).toBe('var(--biolink-surface-muted)');
    expect(painted['--be-background']).toBe('var(--biolink-surface-strong)');
    expect(painted['--be-card']).toBe('var(--biolink-surface-strong)');
    expect(painted['--be-popover']).toBe('var(--biolink-surface-strong)');
    expect(painted['--be-primary']).toBe('var(--biolink-accent)');

    // An unpainted storefront sits directly on the site theme — the
    // dashboard tokens stay coherent there, so nothing is claimed.
    const unpainted = resolveBiolinkThemeVariables(null);
    expect(unpainted['--be-foreground']).toBeUndefined();
    expect(unpainted['--be-border']).toBeUndefined();
    expect(unpainted['--be-accent']).toBeUndefined();
  });

  test('button chrome rounds through --be-radius-button, not the setting utility class', () => {
    for (const setting of radiusSettings) {
      const resolved = resolveBiolinkButtonAppearance({
        btnConfig: {radius: setting},
      });
      expect(resolved.radius).toBe(setting);
      expect(resolved.className).toContain('rounded-button');
      expect(resolved.className.split(/\s+/)).not.toContain(setting);
    }
  });
});

describe('Appearance editor → storefront contract', () => {
  const layout = readSource('biolink-layout.tsx');
  const creator = readSource('creator-profile-layout.tsx');
  const background = fs.readFileSync(
    path.resolve(
      'resources/client/short-links/renderers/biolink-renderer/biolink-background.tsx',
    ),
    'utf8',
  );
  const shop = fs.readFileSync(
    path.resolve(
      'resources/client/dashboard/stores/store-editor/content/widgets/shop-widget/shop-widget-renderer.tsx',
    ),
    'utf8',
  );

  test('Background paints through biolink Background + theme tokens', () => {
    expect(layout).toContain('<Background');
    expect(layout).toContain('resolveBiolinkPublicAppearanceStyle(appearance)');
    expect(background).toContain('cssPropsFromBgConfig(appearance?.bgConfig)');
  });

  test('Buttons style Message, socials, nav active, and product View', () => {
    expect(creator).toContain('style={buttonAppearance.style}');
    expect(creator).toContain('activeButtonStyle={buttonAppearance.style}');
    expect(creator).toContain('buttonAppearance.className');
    expect(creator).toContain('pointer-coarse:min-h-11 pointer-coarse:min-w-11');
    // The shop may wrap the action classes in cn(); assert the resolved
    // appearance values reach it rather than one exact JSX shape.
    expect(shop).toContain('buttonAppearance.className');
    expect(shop).toContain('style={buttonAppearance.style}');
  });

  test('Text typeface and foreground flow from fontConfig + bgConfig.color', () => {
    expect(layout).toContain('appearance?.fontConfig');
    expect(layout).toContain('loadFonts([');
    expect(layout).toContain('resolveBiolinkPublicAppearanceStyle(appearance)');
    const resolver = readSource('biolink-appearance.ts');
    expect(resolver).toContain('fontFamily: appearance?.fontConfig?.family');
    expect(resolver).toContain("color: 'var(--biolink-text)'");
  });

  test('Branding hideBranding is honored on creator and sidebar lockups', () => {
    expect(creator).toContain('appearance?.hideBranding');
    expect(layout).toContain('appearance?.hideBranding');
  });

  test('product page shell also honors hideBranding', () => {
    const productPage = fs.readFileSync(
      path.resolve(
        'resources/client/digital-products/public/digital-product-public-pages.tsx',
      ),
      'utf8',
    );
    expect(productPage).toContain('function ProductBranding');
    expect(productPage).toContain('appearance?.hideBranding');
    expect(productPage).toContain('shouldUseLightBiolinkLogo');
  });
});

describe('storefront appearance token wiring', () => {
  test('sticky Products/About strip does not leak dashboard bg-background', () => {
    const source = readSource('store-front.tsx');
    expect(source).not.toMatch(/sticky[\s\S]{0,200}?bg-background/);
    expect(source).toMatch(/sticky[\s\S]{0,200}?bg-transparent/);
  });

  test('Products/About segmented Tabs follow Appearance button color + roundness', () => {
    const source = readSource('store-front.tsx');
    expect(source).toContain('resolveBiolinkSegmentedTabsAppearance');
    expect(source).toContain('style={segmented.style}');
    expect(source).toContain('indicatorClass={segmented.indicatorClassName}');
    expect(source).toContain('className={segmented.tabClassName}');
    expect(source).not.toContain('variant="line"');
    expect(source).not.toContain('rounded-full');

    const segmented = resolveBiolinkSegmentedTabsAppearance({
      btnConfig: {radius: 'rounded-sm', shadow: 'strong', color: '#000000'},
    });
    expect(segmented.listClassName).toContain('rounded-card');
    expect(segmented.listClassName).toContain(
      'bg-[var(--biolink-surface,var(--color-background))]',
    );
    expect(segmented.listClassName).toContain('--biolink-surface-filter');
    expect(segmented.listClassName).toContain(
      'group-data-horizontal/tabs:h-auto',
    );
    // Soft-pop Strong/Hard need inset room so the cast sits inside the
    // track — symmetric, so the active pill stays centred instead of
    // hugging the top-left corner.
    expect(segmented.listClassName).toContain('p-2');
    expect(segmented.listClassName).not.toContain('pe-3');
    expect(segmented.listClassName).not.toContain('pb-3');
    expect(segmented.indicatorClassName).toContain(
      '[background:var(--biolink-button-background)]!',
    );
    // Track wears rounded-card so it wraps the rounded-button pill concentrically.
    expect(segmented.indicatorClassName).toContain('rounded-button');
    expect(segmented.tabClassName).toContain('rounded-button');
    expect(segmented.tabClassName).toContain(
      'data-active:text-[var(--biolink-button-text)]!',
    );
    expect(segmented.style).toMatchObject({
      '--biolink-button-background': '#000000',
      '--biolink-tab-active-shadow':
        'rgb(0 0 0 / 30%) 0.3rem 0.3rem 0.4rem 0px',
    });

    const flat = resolveBiolinkSegmentedTabsAppearance({
      btnConfig: {radius: 'rounded-sm', shadow: 'none', color: '#000000'},
    });
    expect(flat.listClassName).toContain('p-1');
    expect(flat.listClassName).not.toContain('pe-3');
    expect(flat.indicatorClassName).toContain('rounded-button');
  });

  test('sidebar biolink shell paints from --biolink tokens', () => {
    const source = readSource('biolink-layout.tsx');
    expect(source).toContain('biolinkSurfaceClassName');
    expect(source).not.toContain('bg-background/45');
    expect(source).not.toContain('text-foreground shadow-lg');
  });

  test('sidebar shop column forwards live appearance into the shop widget', () => {
    const source = readSource('biolink-layout.tsx');
    expect(source).toMatch(
      /function ShopColumn[\s\S]*?appearance[\s\S]*?appearance=\{appearance\}/,
    );
  });
});

describe('container corner roundness', () => {
  test('falls back to Round when the creator picked nothing', () => {
    const appearances: (BiolinkAppearanceConfig | null | undefined)[] = [
      null,
      undefined,
      {btnConfig: {}},
    ];

    for (const appearance of appearances) {
      const remapped = resolveBiolinkRadiusVariables(appearance);

      expect(resolveBiolinkContainerRadius(appearance)).toEqual({
        className: 'rounded-card-sm',
        avatarClassName: 'rounded-card-sm',
        value: remapped['--be-radius-card-sm'],
        avatarValue: remapped['--be-radius-card-sm'],
      });
    }
  });

  test('steps the four settings up to the container radius scale', () => {
    const cases: Record<
      RadiusSetting,
      {
        className: BiolinkContainerRadius;
        avatarClassName: BiolinkContainerRadius | 'rounded-full';
      }
    > = {
      'rounded-none': {
        className: 'rounded-none',
        avatarClassName: 'rounded-none',
      },
      'rounded-sm': {
        className: 'rounded-card-sm',
        avatarClassName: 'rounded-card-sm',
      },
      'rounded-lg': {
        className: 'rounded-card',
        avatarClassName: 'rounded-card',
      },
      'rounded-full': {
        className: 'rounded-4xl',
        avatarClassName: 'rounded-full',
      },
    };

    for (const setting of radiusSettings) {
      const resolved = resolveBiolinkContainerRadius({
        btnConfig: {radius: setting},
      });

      expect({
        className: resolved.className,
        avatarClassName: resolved.avatarClassName,
      }).toEqual(cases[setting]);
    }
  });

  test('crop frames get the length the page renders with', () => {
    // The crop dialog is portalled into the dashboard, outside the biolink root
    // that remaps `--be-radius-*`, so these are the remapped lengths themselves
    // rather than `var(--radius-card*)` (which would resolve to the dashboard's
    // radius in there).
    const cases: Record<RadiusSetting, {value: string; avatarValue: string}> = {
      'rounded-none': {value: '0px', avatarValue: '0px'},
      'rounded-sm': {value: '8px', avatarValue: '8px'},
      'rounded-lg': {value: '18px', avatarValue: '18px'},
      'rounded-full': {value: 'var(--radius-4xl)', avatarValue: '9999px'},
    };

    for (const setting of radiusSettings) {
      const resolved = resolveBiolinkContainerRadius({
        btnConfig: {radius: setting},
      });

      expect({
        value: resolved.value,
        avatarValue: resolved.avatarValue,
      }).toEqual(cases[setting]);
    }
  });
});

describe('theme interaction accents', () => {
  test('uses a saved button color when it stays visible on storefront surfaces', () => {
    const style = resolveBiolinkPublicAppearanceStyle({
      bgConfig: {backgroundColor: '#e4d9ff', color: '#15151d'},
      btnConfig: {color: '#426b4b'},
    });
    expect(style['--biolink-interaction-accent']).toBe('#426b4b');
    expect(style['--biolink-avatar-radius']).toBe('8px');
  });

  test('keeps a custom primary color legible in both default storefront schemes', () => {
    const style = resolveBiolinkPublicAppearanceStyle({
      btnConfig: {color: '#24542a'},
    });
    expect(style['--biolink-interaction-accent']).toBe(
      'light-dark(#24542a, var(--biolink-accent))',
    );
  });

  test('falls back to contrasting ink for a pale accent on a light surface', () => {
    const style = resolveBiolinkPublicAppearanceStyle({
      bgConfig: {backgroundColor: '#e4d9ff', color: '#15151d'},
      btnConfig: {color: '#fbfcfa', radius: 'rounded-full'},
    });
    expect(style['--biolink-interaction-accent']).toBe('#000000');
    expect(style['--biolink-avatar-radius']).toBe('9999px');
  });
});

describe('creator profile card wiring', () => {
  const source = readSource('creator-profile-layout.tsx');

  test('drives the card shell, avatar and About panel from one radius', () => {
    expect(source).toContain('resolveBiolinkContainerRadius(appearance)');
    expect(source).toMatch(
      /biolinkSurfaceClassName,\s*'gap-0 py-0',[\s\S]*?containerRadius\.className/,
    );
    expect(source).toContain("cn(biolinkAvatarClassName, 'size-full')");
    expect(source).not.toContain('style={avatarInnerStyle}');
    expect(source).toMatch(
      /function AboutSection[\s\S]*?containerRadius\.className/,
    );
    expect(source).not.toContain('rounded-card-sm');
  });

  test('passes the remapped button radius token to the bottom navigation bar', () => {
    // Setting names (rounded-sm|lg|…) bypass --be-radius-button; rounded-button
    // is what the Appearance radius scale remaps on the page root.
    expect(source).toContain('radius="rounded-button"');
    expect(source).not.toContain('radius={buttonAppearance.radius}');
  });

  test('shop View actions receive the same live appearance as the rest of the card', () => {
    expect(source).toMatch(
      /function ShopSection[\s\S]*?appearance[\s\S]*?<ShopWidgetRenderer[\s\S]*?appearance=\{appearance\}/,
    );
  });

  test('passes the resolved button appearance to the bottom navigation bar', () => {
    expect(source).toContain(
      'activeButtonClassName={buttonAppearance.className}',
    );
    expect(source).toContain('activeButtonStyle={buttonAppearance.style}');
  });

  test('frames the avatar at the size the editor previews', () => {
    // The overlap lives on the unclipped wrapper so the verified badge can
    // sit outside the clipped avatar without changing the 88px avatar size.
    expect(source).toContain('relative z-10 -mt-10 size-22 shrink-0');
    expect(source).toContain("cn(biolinkAvatarClassName, 'size-full')");
    // Edge-to-edge photo — no heavy p-1 surface pad frame.
    expect(source).not.toContain('bg-[var(--biolink-surface-strong)] p-1');
    expect(source).not.toContain('ring-2 ring-[var(--biolink-surface-edge)]');
    expect(biolinkAvatarClassName).toContain('after:rounded-[inherit]');
    expect(source).toContain("aria-label={trans(message('Verified creator'))}");
    expect(source).toContain('fill-[var(--biolink-accent)] text-[var(--biolink-accent-foreground)]');
  });

  test('sizes name and title beside the avatar without single-line truncate', () => {
    expect(source).toContain('grid-cols-[auto_minmax(0,1fr)] items-end');
    expect(source).toContain('text-xl leading-snug font-semibold');
    expect(source).toContain('sm:text-2xl');
    expect(source).toContain('line-clamp-2 text-sm leading-snug');
    // Truncating the title to one ellipsis line hid roles like Architect.
    expect(source).not.toContain(
      'mt-0.5 truncate text-sm text-[var(--biolink-muted-text)]',
    );
  });

  test('rings the avatar with the wrapper radius at every setting', () => {
    expect(biolinkAvatarClassName).toContain('after:rounded-[inherit]');
    expect(biolinkAvatarClassName).toContain(
      'rounded-[var(--biolink-avatar-radius)]',
    );
    expect(biolinkAvatarClassName).not.toContain('ring-2');
  });

  test('does not nest a tighter inner radius under a pad frame', () => {
    expect(source).not.toContain('avatarInnerStyle');
    expect(source).not.toContain('calc(${containerRadius.avatarValue} - 4px)');
  });

  test('draws the cover at the 3:1 box the editor crops to', () => {
    expect(source).toContain(
      'relative aspect-[3/1] w-full shrink-0 overflow-hidden rounded-t-[inherit]',
    );
  });

  test('clips the cover image to the 3:1 frame without stretching it', () => {
    expect(source).toContain(
      'aspect-[3/1] w-full shrink-0 overflow-hidden',
    );
    expect(source).toMatch(
      /className="absolute -inset-px block size-\[calc\(100%_\+_2px\)\] max-w-none object-cover object-center"\s+src=\{profile\.cover_url\}/,
    );
  });
});

describe('storefront surface edge chrome', () => {
  const layoutSource = readSource('creator-profile-layout.tsx');
  const shopSource = fs.readFileSync(
    path.resolve(
      'resources/client/dashboard/stores/store-editor/content/widgets/shop-widget/shop-widget-renderer.tsx',
    ),
    'utf8',
  );

  test('composes the shared ring and chosen shadow on public surfaces', () => {
    expect(biolinkSurfaceClassName).toContain(biolinkSurfaceEdgeClassName);
    expect(biolinkSurfaceEdgeClassName).toContain('--biolink-surface-edge');
    expect(biolinkSurfaceClassName).toContain('--biolink-surface-shadow');
    expect(
      resolveBiolinkPublicAppearanceStyle({btnConfig: {shadow: 'strong'}})[
        '--biolink-surface-shadow'
      ],
    ).toBe('rgb(0 0 0 / 30%) 0.3rem 0.3rem 0.4rem 0px');
  });

  test('creator, About, nav and product cards use the same finish', () => {
    expect(layoutSource).toContain('biolinkSurfaceClassName');
    expect(shopSource).toContain('root: biolinkSurfaceClassName');
    expect(shopSource).toContain("buttonVariants({variant: 'ghost', size: 'sm'})");
    expect(shopSource).not.toContain('titleHref=');
  });

  test('bottom nav no longer stacks a CSS border on top of a second ring', () => {
    expect(layoutSource).not.toContain(
      'border-[var(--biolink-border)] bg-[var(--biolink-surface)]/95',
    );
    expect(layoutSource).not.toContain(
      'ring-[color-mix(in_srgb,var(--biolink-text)_8%,transparent)]',
    );
  });

  test('avatar has an inset edge without an outer shadow', () => {
    expect(biolinkAvatarClassName).toContain('after:border-[var(--biolink-border)]');
    expect(biolinkAvatarClassName).not.toContain('shadow-');
    expect(layoutSource).not.toMatch(
      /<Avatar\.Root[\s\S]{0,500}?style=\{\{boxShadow:/,
    );
  });

  test('skill chips are soft filled pills that follow Appearance roundness', () => {
    expect(layoutSource).toContain('formatSkillLabel');
    expect(layoutSource).toContain('variant="secondary"');
    expect(layoutSource).toContain('rounded-badge');
    // Ink-tinted fill + ring — readable on the white card face.
    expect(layoutSource).toContain(
      'bg-[color-mix(in_srgb,var(--biolink-text)_8%,var(--biolink-surface))]!',
    );
    expect(layoutSource).toContain('ring-1 ring-(color:--biolink-border)');
    expect(layoutSource).toContain('border-transparent');
  });
});

describe('storefront bottom nav appearance wiring', () => {
  const navSource = fs.readFileSync(
    path.resolve(
      'common/foundation/resources/client/shadcn/bottom-nav-bar.tsx',
    ),
    'utf8',
  );

  test('paints the active button from the appearance design, not theme chrome', () => {
    // The style object sets the --biolink-button-* vars on the button; the
    // className paints fill/text/border from those vars, mirroring the
    // social buttons.
    expect(navSource).toContain('activeButtonClassName');
    expect(navSource).toContain('activeButtonStyle');
    expect(navSource).toContain(
      'style={isActive ? activeButtonStyle : undefined}',
    );
    // The old combined active string is gone: when an appearance is provided
    // its classes reach `cn()` unopposed, so no merge order decides the winner.
    expect(navSource).not.toContain(
      '"bg-primary text-primary-foreground shadow-sm gap-2"',
    );
  });

  test('keeps theme chrome as the default when no appearance is passed', () => {
    // The old strings survive only as the fallback for callers that pass no
    // appearance, so the component default is unchanged.
    expect(navSource).toMatch(
      /activeButtonClassName \?\?\s*"bg-primary text-primary-foreground shadow-sm"/,
    );
    expect(navSource).toContain(
      '"text-muted-foreground hover:bg-accent hover:text-accent-foreground"',
    );
    expect(navSource).toContain('bg-card/95');
  });

  test('storefront bottom nav shells with --biolink-* instead of dashboard card chrome', () => {
    const layout = fs.readFileSync(
      path.resolve(
        'resources/client/short-links/renderers/biolink-renderer/creator-profile-layout.tsx',
      ),
      'utf8',
    );
    expect(layout).toContain('supports-[backdrop-filter]:bg-[var(--biolink-surface)]');
    expect(layout).toContain('inactiveButtonClassName');
    expect(layout).toContain('text-[var(--biolink-muted-text)]');
    expect(layout).toContain("if (isPreview && hasProducts) return 'products';");
    expect(layout).toContain("if (isPreview && hasServices) return 'services';");
    expect(layout).toContain("return 'profile';");
  });

  test('follows the appearance label color on the active label span', () => {
    // The span would otherwise pin `text-primary-foreground` over the
    // inherited button color; with an appearance it reads the same label var
    // the style object sets on the button.
    expect(navSource).toContain('"text-[var(--biolink-button-text)]"');
    expect(navSource).toMatch(
      /activeButtonClassName\s*\?\s*"text-\[var\(--biolink-button-text\)\]"/,
    );
    expect(navSource).not.toContain('isActive ? "text-primary-foreground"');
  });

  test('leaves the dashboard bottom navbar on its own component', () => {
    const dashboardNav = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/layout/mobile-bottom-navbar.tsx',
      ),
      'utf8',
    );
    expect(dashboardNav).not.toContain('BottomNavBar');
    expect(dashboardNav).not.toContain('bottom-nav-bar');
    expect(navSource).not.toContain('MobileBottomNavbar');
  });
});

describe('creator profile editor wiring', () => {
  const source = fs.readFileSync(
    path.resolve(
      'resources/client/dashboard/stores/store-editor/creator-profile-editor.tsx',
    ),
    'utf8',
  );

  test('keeps the editor cover and avatar on dashboard chrome', () => {
    // Corner roundness is a storefront choice, previewed by the phone live
    // preview. The Profile form tiles must not mutate with it — a creator
    // changing a storefront setting should never re-skin the dashboard
    // controls (or the crop dialog frames portalled into it).
    expect(source).not.toContain('resolveBiolinkContainerRadius');
    expect(source).not.toContain('containerRadius');
    expect(source).not.toContain('cropRadius=');
    expect(source).not.toContain('previewClassName=');
    expect(source).not.toContain('--biolink-');
    // The avatar stays a plain dashboard avatar tile, but the approved
    // mobile composition now overlays it on the cover instead of placing it
    // in a separate max-width field.
    expect(source).toContain('className="size-22 max-w-22"');
    expect(source).toContain(
      'className="absolute start-4 bottom-0 z-10 w-fit translate-y-1/2"',
    );
    expect(source).not.toContain('bg-[var(--biolink-surface-strong)]');
  });

  test('crops the cover at the same 3:1 box the card renders', () => {
    expect(source).toContain('aspect={3}');
    // Full-width banner: the tile's inline aspect-ratio drives the height
    // off the column width, so the editor previews the storefront box.
    expect(source).toMatch(/<CroppedCover\s+className="w-full"/);
  });
});

const LIGHT_GREEN_GRADIENT = 'linear-gradient(90deg, #56ab2f, #a8e063)';
const MAUVE_GRADIENT = 'linear-gradient(90deg, #b79891, #94716b)';
const DARK_GRADIENT = 'linear-gradient(90deg, #29323c, #485563)';

function measuredContrast(first: string, second: string): number {
  const ratio = measureContrastRatio(first, second);
  if (ratio === null) {
    throw new Error(`unparseable test pair: ${first} / ${second}`);
  }
  return ratio;
}

function buttonVars(
  resolved: ResolvedBiolinkButtonAppearance,
): Record<string, string> {
  return resolved.style as unknown as Record<string, string>;
}

describe('storefront appearance contrast', () => {
  test('P0-1 stale white on light green gradient derives black text (white vs #7fc549 2.10:1 → black 9.98:1)', () => {
    const average = sampleGradientAverage(LIGHT_GREEN_GRADIENT);
    expect(average).toBe('#7fc549');
    // The failing pair, as carried: white text on the light gradient face.
    expect(measuredContrast('#ffffff', average as string)).toBeLessThan(
      MIN_TEXT_CONTRAST,
    );

    const variables = resolveBiolinkThemeVariables({
      bgConfig: {backgroundImage: LIGHT_GREEN_GRADIENT, color: '#ffffff'},
    });
    expect(variables['--biolink-text']).toBe('#000000');
    expect(
      measuredContrast(
        variables['--biolink-text'] as string,
        average as string,
      ),
    ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  test('P0-1 absent foreground on mauve gradient derives black text (white vs #a6847e 3.37:1 → black 6.22:1)', () => {
    const average = sampleGradientAverage(MAUVE_GRADIENT);
    expect(average).toBe('#a6847e');
    expect(measuredContrast('#ffffff', average as string)).toBeLessThan(
      MIN_TEXT_CONTRAST,
    );

    const variables = resolveBiolinkThemeVariables({
      bgConfig: {backgroundImage: MAUVE_GRADIENT},
    });
    expect(variables['--biolink-text']).toBe('#000000');
    expect(
      measuredContrast(
        variables['--biolink-text'] as string,
        average as string,
      ),
    ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  test('P0-1 explicit white on dark gradient is respected untouched (white vs #394450 9.92:1)', () => {
    const average = sampleGradientAverage(DARK_GRADIENT);
    expect(average).toBe('#394450');
    expect(
      measuredContrast('#ffffff', average as string),
    ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);

    const variables = resolveBiolinkThemeVariables({
      bgConfig: {backgroundImage: DARK_GRADIENT, color: '#ffffff'},
    });
    expect(variables['--biolink-text']).toBe('#ffffff');
  });

  test('P0-1 explicit colors on solid backgrounds keep verbatim behavior', () => {
    // P0-1 is scoped to gradient/image faces; a solid pair is untouched even
    // when it fails, so creators keep full control there.
    const variables = resolveBiolinkThemeVariables({
      bgConfig: {backgroundColor: '#ffffff', color: '#ffffff'},
    });
    expect(variables['--biolink-text']).toBe('#ffffff');
  });

  test('keep-list: white text resolves a black surface with #e0e0e0 muted at 15.91:1', () => {
    const variables = resolveBiolinkThemeVariables({
      bgConfig: {backgroundColor: '#111111', color: '#ffffff'},
    });
    expect(variables['--biolink-text']).toBe('#ffffff');
    expect(variables['--biolink-surface']).toContain('#000');
    expect(variables['--biolink-muted-text']).toBe('#e0e0e0');
    expect(
      measuredContrast(
        variables['--biolink-muted-text'] as string,
        '#000000',
      ).toFixed(2),
    ).toBe('15.91');
  });

  test('P0-2 glass on light gradient derives black text and tint (black vs #79b54b face 8.52:1)', () => {
    const appearance = resolveBiolinkButtonAppearance({
      bgConfig: {backgroundImage: LIGHT_GREEN_GRADIENT},
      btnConfig: {variant: 'glass'},
    });
    expect(buttonVars(appearance)['--biolink-button-text']).toBe('#000000');
    expect(buttonVars(appearance)['--biolink-button-background']).toContain(
      'color-mix(in srgb, #000000 10%, transparent)',
    );
    // Recompute the rendered face independently: 10% black wash plus the
    // white sheen over the gradient average.
    const face = '#79b54b';
    expect(measuredContrast('#000000', face).toFixed(2)).toBe('8.52');
    expect(measuredContrast('#000000', face)).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST,
    );
  });

  test('P0-2 glass on dark gradient derives white text and tint (white vs #565f69 face 6.49:1)', () => {
    const appearance = resolveBiolinkButtonAppearance({
      bgConfig: {backgroundImage: DARK_GRADIENT},
      btnConfig: {variant: 'glass'},
    });
    expect(buttonVars(appearance)['--biolink-button-text']).toBe('#ffffff');
    expect(buttonVars(appearance)['--biolink-button-background']).toContain(
      'color-mix(in srgb, #ffffff 10%, transparent)',
    );
    const face = '#565f69';
    expect(measuredContrast('#ffffff', face).toFixed(2)).toBe('6.49');
    expect(measuredContrast('#ffffff', face)).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST,
    );
  });

  test('P0-2 glass without a painted background falls back to theme foreground, not near-white primary', () => {
    // The old default (`--color-primary-foreground`) is near-white in the
    // light scheme — ~1.03:1 on the default whitish glass face. The theme
    // foreground token reads on the face in both schemes instead.
    const appearance = resolveBiolinkButtonAppearance({
      btnConfig: {variant: 'glass'},
    });
    expect(buttonVars(appearance)['--biolink-button-text']).toBe(
      'var(--color-foreground)',
    );
  });

  test('P0-3 solid white fill derives a black label (white vs white 1.00:1 → 21.00:1)', () => {
    const appearance = resolveBiolinkButtonAppearance({
      btnConfig: {color: '#ffffff'},
    });
    expect(buttonVars(appearance)['--biolink-button-background']).toBe(
      '#ffffff',
    );
    expect(buttonVars(appearance)['--biolink-button-text']).toBe('#000000');
    expect(measuredContrast('#000000', '#ffffff').toFixed(2)).toBe('21.00');
  });

  test('P0-3 solid black fill derives a white label (21.00:1)', () => {
    const appearance = resolveBiolinkButtonAppearance({
      btnConfig: {color: '#000000'},
    });
    expect(buttonVars(appearance)['--biolink-button-text']).toBe('#ffffff');
  });

  test('P0-3 solid set label derives its fill (black label → white fill, 21.00:1)', () => {
    const appearance = resolveBiolinkButtonAppearance({
      btnConfig: {textColor: '#000000'},
    });
    expect(buttonVars(appearance)['--biolink-button-background']).toBe(
      '#ffffff',
    );
    expect(buttonVars(appearance)['--biolink-button-text']).toBe('#000000');
  });

  test('P0-4 outline on a black card resolves a white stroke (white vs black 21.00:1)', () => {
    // White page text resolves a black card surface; the unset outline stroke
    // must read on that surface instead of a light scheme primary (2.80:1).
    const appearance = resolveBiolinkButtonAppearance({
      bgConfig: {color: '#ffffff'},
      btnConfig: {variant: 'outline'},
    });
    expect(buttonVars(appearance)['--biolink-button-border']).toBe('#ffffff');
    expect(buttonVars(appearance)['--biolink-button-text']).toBe('#ffffff');
    expect(measuredContrast('#ffffff', '#000000').toFixed(2)).toBe('21.00');
  });

  test('P0-4 outline on a dark gradient resolves a white stroke (white vs #394450 9.92:1)', () => {
    const appearance = resolveBiolinkButtonAppearance({
      bgConfig: {backgroundImage: DARK_GRADIENT},
      btnConfig: {variant: 'outline'},
    });
    expect(buttonVars(appearance)['--biolink-button-border']).toBe('#ffffff');
    expect(buttonVars(appearance)['--biolink-button-text']).toBe('#ffffff');
    const average = sampleGradientAverage(DARK_GRADIENT);
    expect(
      measuredContrast('#ffffff', average as string),
    ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  test('P0-5 default buttons on a light custom background resolve concrete scheme-safe colors (black fill + white label 21.00:1)', () => {
    // Theme tokens flip per OS scheme (dark primary on a light page is
    // ~1.2–1.4:1); derived concrete colors render identically everywhere.
    const appearance = resolveBiolinkButtonAppearance({
      bgConfig: {backgroundColor: '#f5f5f5'},
    });
    const style = buttonVars(appearance);
    expect(style['--biolink-button-background']).toBe('#000000');
    expect(style['--biolink-button-text']).toBe('#ffffff');
    expect(style['--biolink-button-border']).toBe('#000000');
    expect(style['--biolink-button-focus']).toBe('#000000');
    for (const key of [
      '--biolink-button-background',
      '--biolink-button-text',
      '--biolink-button-border',
      '--biolink-button-focus',
    ]) {
      expect(String(style[key])).not.toContain('var(');
    }
  });

  test('default buttons without a custom appearance keep the scheme-correct theme pair', () => {
    // Unpainted storefronts follow the active site's primary pair.
    for (const appearance of [null, undefined, {}] as const) {
      const resolved = buttonVars(resolveBiolinkButtonAppearance(appearance));
      expect(resolved['--biolink-button-background']).toBe(
        'var(--color-primary)',
      );
      expect(resolved['--biolink-button-text']).toBe(
        'var(--color-primary-foreground)',
      );
    }
  });
});

describe('painted-panel accent pair', () => {
  test('a dark chosen surface uses the accessible brand accent pair', () => {
    // White page text resolves a black card surface, which needs a lighter blue.
    const variables = resolveBiolinkThemeVariables({
      bgConfig: {backgroundColor: '#111111', color: '#ffffff'},
    });
    expect(variables['--biolink-surface']).toContain('#000');
    expect(variables['--biolink-accent']).toBe('#60A5FA');
    expect(variables['--biolink-focus']).toBe('#60A5FA');
    expect(variables['--biolink-accent-foreground']).toBe('#0A0A0A');

    const accent = variables['--biolink-accent'] as string;
    expect(measuredContrast(accent, '#000000')).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST,
    );
    expect(
      measuredContrast(variables['--biolink-focus'] as string, '#000000'),
    ).toBeGreaterThanOrEqual(3);
    expect(
      measuredContrast(
        variables['--biolink-accent-foreground'] as string,
        accent,
      ),
    ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  test('a light chosen surface uses the scheme-independent cobalt brand accent', () => {
    // The site theme can be dark even when this painted surface is light.
    const variables = resolveBiolinkThemeVariables({
      bgConfig: {backgroundColor: '#f5f5f5', color: '#000000'},
    });
    expect(variables['--biolink-surface']).toContain('#fff');
    expect(variables['--biolink-accent']).toBe('#2563EB');
    expect(variables['--biolink-accent-foreground']).toBe(
      '#FFFFFF',
    );
    expect(variables['--biolink-focus']).toBe('#2563EB');
    for (const key of [
      '--biolink-accent',
      '--biolink-accent-foreground',
      '--biolink-focus',
    ] as const) {
      expect(String(variables[key])).not.toContain('var(');
    }

    const accent = variables['--biolink-accent'] as string;
    expect(measuredContrast(accent, '#ffffff')).toBeGreaterThanOrEqual(
      MIN_TEXT_CONTRAST,
    );
    expect(
      measuredContrast(variables['--biolink-focus'] as string, '#ffffff'),
    ).toBeGreaterThanOrEqual(3);
    expect(
      measuredContrast(
        variables['--biolink-accent-foreground'] as string,
        accent,
      ),
    ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });

  test('an unpainted store resolves the same theme pair consumers fall back to', () => {
    for (const appearance of [null, undefined, {}] as const) {
      const variables = resolveBiolinkThemeVariables(appearance);
      expect(variables['--biolink-accent']).toBe('var(--color-primary)');
      expect(variables['--biolink-accent-foreground']).toBe(
        'var(--color-primary-foreground)',
      );
      expect(variables['--biolink-focus']).toBe('var(--be-primary)');
    }
  });
});

describe('gradient preset contrast data', () => {
  test('P1-1 every shipped preset text color passes on its own stops', () => {
    for (const entry of GradientBackgrounds) {
      if (!entry.color || !entry.backgroundImage) continue;
      const stops = entry.backgroundImage.match(
        /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi,
      );
      expect(stops?.length).toBeGreaterThan(0);
      for (const stop of stops as string[]) {
        expect(
          measuredContrast(entry.color, stop),
          `${entry.backgroundImage} text ${entry.color} on ${stop}`,
        ).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      }
    }
  });

  test('P1-1 green #56ab2f→#a8e063 and mauve #b79891→#94716b ship no failing white (derive black)', () => {
    const green = GradientBackgrounds.find(entry =>
      entry.backgroundImage?.includes('#56ab2f'),
    );
    const mauve = GradientBackgrounds.find(entry =>
      entry.backgroundImage?.includes('#b79891'),
    );
    expect(green).toBeDefined();
    expect(mauve).toBeDefined();
    expect(green?.color).toBeUndefined();
    expect(mauve?.color).toBeUndefined();
    expect(deriveGradientTextColor(green?.backgroundImage)).toBe('#000000');
    expect(deriveGradientTextColor(mauve?.backgroundImage)).toBe('#000000');
  });

  test('gradient sampler ignores image backgrounds and unparseable input', () => {
    expect(
      sampleGradientAverage('url(https://example.com/bg.webp)'),
    ).toBeNull();
    expect(sampleGradientAverage(undefined)).toBeNull();
    expect(sampleGradientAverage('definitely-not-a-gradient')).toBeNull();
  });
});

describe('storefront contrast wiring', () => {
  test('P1-6 branding lockups are image-only (wordmark carries the name)', () => {
    // Round-2 wiring decision: the logo slots render the full wordmark and
    // no site_name text span sits next to the image (the name is in the
    // wordmark). The lockup must still expose an accessible name.
    for (const file of ['biolink-layout.tsx', 'creator-profile-layout.tsx']) {
      const source = fs.readFileSync(
        path.resolve(
          'resources/client/short-links/renderers/biolink-renderer',
          file,
        ),
        'utf8',
      );
      expect(source).not.toContain('>{branding.site_name}</span>');
      expect(source).not.toContain('{site_name}</span>');
      // accessible name survives: profile keeps its aria-label, both keep
      // the img alt (:site logo).
      expect(source).toContain(':site logo');
    }
  });

  test('gradient picks derive the foreground when the preset ships none', () => {
    const source = fs.readFileSync(
      path.resolve(
        'common/foundation/resources/client/background-selector/gradients/gradient-background-tab.tsx',
      ),
      'utf8',
    );
    expect(source).toContain('deriveGradientTextColor');
    expect(source).toMatch(
      /color:\s*gradient\.color\s*\?\?\s*deriveGradientTextColor/,
    );
  });

  test('button editor cross-validates the button color pair without blocking save', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/stores/store-editor/appearance/button-style.tsx',
      ),
      'utf8',
    );
    expect(source).toContain('measureContrastRatio');
    expect(source).toContain('MIN_TEXT_CONTRAST');
    expect(source).toContain('text-warning');
  });

  test('review warning amber follows the painted surface and contrasts with its neutral rating track', () => {
    expect(resolveBiolinkThemeVariables(null)['--biolink-warning']).toBe(
      'var(--color-warning)',
    );
    for (const [background, foreground, track] of [
      ['#ffffff', '#000000', '#dbdbdb'],
      ['#111111', '#ffffff', '#242424'],
    ]) {
      const vars = resolveBiolinkThemeVariables({
        bgConfig: {backgroundColor: background, color: foreground},
      });
      const amber = vars['--biolink-warning'];
      expect(measureContrastRatio(amber, vars['--biolink-surface-solid'])).toBeGreaterThanOrEqual(3);
      expect(measureContrastRatio(amber, track)).toBeGreaterThanOrEqual(3);
    }
  });

  test('pattern backgrounds derive contrast-safe foregrounds and glass keeps a translucent edge', () => {
    const patternVars = resolveBiolinkThemeVariables({
      bgConfig: {
        backgroundImage: 'linear-gradient(45deg, var(--bg-pattern-front) 50%, var(--bg-pattern-back) 50%)',
        backgroundColor: '#f5f5f5',
        patternFrontColor: '#111111',
      } as BiolinkAppearanceConfig['bgConfig'],
    });
    expect(patternVars['--biolink-text']).toBe('#000000');
    expect(patternVars['--biolink-positive']).toBe('oklch(0.49 0.192 149.58)');

    const darkVars = resolveBiolinkThemeVariables({
      bgConfig: {backgroundColor: '#111111', color: '#ffffff'},
    });
    expect(darkVars['--biolink-positive']).toBe('oklch(0.7227 0.192 149.58)');

    const glass = resolveBiolinkButtonAppearance({
      bgConfig: {backgroundColor: '#ffffff', color: '#000000'},
      btnConfig: {variant: 'glass'},
    });
    expect(buttonVars(glass)['--biolink-button-border']).toContain('color-mix(');
  });
});


describe('keyboard focus contrast on painted storefront cards', () => {
  test('keeps the saved dark CTA fill but resolves a visible offset outline', () => {
    const {style} = resolveBiolinkButtonAppearance({
      bgConfig: {backgroundColor: '#111827', color: '#f9fafb'},
      btnConfig: {variant: 'solid', color: '#2563eb', textColor: '#ffffff'},
    });
    expect(style).toMatchObject({
      '--biolink-button-background': '#2563eb',
      '--biolink-button-text': '#ffffff',
      '--biolink-button-focus': '#ffffff',
    });
    const focus = (style as Record<string, string>)['--biolink-button-focus'];
    for (const panel of ['#000000', '#383838', '#111827']) {
      expect(measureContrastRatio(focus, panel)).toBeGreaterThanOrEqual(3);
    }
  });

  test('preserves an already contrasting light storefront focus color', () => {
    const {style} = resolveBiolinkButtonAppearance({
      bgConfig: {backgroundColor: '#f8fafc', color: '#1e293b'},
      btnConfig: {variant: 'solid', color: '#1e293b', textColor: '#ffffff'},
    });
    expect(style).toMatchObject({'--biolink-button-focus': '#1e293b'});
  });
});


describe('storefront Style finish', () => {
  test.each([
    {variant: 'solid', fill: '#fff', filter: 'none', edge: 'var(--biolink-border)'},
    {variant: 'glass', fill: 'color-mix(in srgb, #fff 78%, transparent)', filter: 'blur(24px) saturate(1.5)', edge: 'var(--biolink-border)'},
    {variant: 'outline', fill: 'transparent', filter: 'none', edge: 'color-mix(in srgb, var(--biolink-text) 55%, transparent)'},
  ] as const)('changes the shared $variant finish and keeps an opaque dialog surface', ({variant, fill, filter, edge}) => {
    const appearance = {
      bgConfig: {backgroundColor: '#f0fdf4', color: '#191919'},
      btnConfig: {variant, radius: 'rounded-lg', shadow: 'soft'},
    } as const;
    expect(resolveBiolinkPublicAppearanceStyle(appearance)).toMatchObject({
      '--biolink-surface': fill,
      '--biolink-surface-filter': filter,
      '--biolink-surface-edge': edge,
      '--biolink-surface-solid': '#fff',
      '--be-radius-card': '18px',
      '--biolink-surface-shadow': 'rgb(0 0 0 / 20%) 0.2rem 0.2rem 0.4rem 0px',
    });
  });

  test('uses the Solid finish for older records without a variant', () => {
    const defaults = resolveBiolinkThemeVariables(null);
    expect(defaults['--biolink-surface']).toBe('var(--color-background)');
    expect(defaults['--biolink-surface-solid']).toBe('var(--color-background)');
    expect(defaults['--biolink-surface-filter']).toBe('none');
    expect(resolveBiolinkThemeVariables({btnConfig: {radius: 'rounded-full'}}))
      .toMatchObject({
        '--biolink-surface': defaults['--biolink-surface'],
        '--be-radius-card': '32px',
      });
  });

  test('provides a contrast wash for outline cards on photos and low-contrast colors', () => {
    for (const bgConfig of [
      {backgroundImage: 'url("/cover.webp")', color: '#191919'},
      {backgroundColor: '#111111', color: '#191919'},
    ]) {
      expect(resolveBiolinkThemeVariables({bgConfig, btnConfig: {variant: 'outline'}}))
        .toMatchObject({
          '--biolink-surface': 'color-mix(in srgb, #fff 78%, transparent)',
          '--biolink-surface-filter': 'none',
        });
    }
  });

  test('gives the active tab a visible border with a transparent Outline fill', () => {
    const tabs = resolveBiolinkSegmentedTabsAppearance({btnConfig: {variant: 'outline'}});
    expect(tabs.indicatorClassName).toContain('border border-[var(--biolink-button-border)]');
    expect(tabs.style).toMatchObject({
      '--biolink-button-background': 'transparent',
      '--biolink-tab-active-filter': 'none',
    });
  });
});
