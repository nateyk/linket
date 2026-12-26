import {resolveBiolinkRadiusVariables} from '@app/short-links/renderers/biolink-renderer/biolink-appearance';
import {appearanceHeaderClassnames} from '@app/dashboard/stores/store-editor/appearance/header-classnames';
import {useBiolinkEditorStore} from '@app/dashboard/stores/store-editor/biolink-editor-store';
import {BiolinkAppearanceConfigBtnConfig} from '@app/gen/schemas/biolink-appearance-config-btn-config';
import {
  measureContrastRatio,
  MIN_TEXT_CONTRAST,
} from '@common/background-selector/gradients/gradient-backgrounds';
import {ColorField} from '@ui/color-picker/color-field';
import {Trans} from '@ui/i18n/trans';
import {useIsDarkMode} from '@ui/themes/use-is-dark-mode';
import {cn} from '@ui/utils/cn';
import Color from 'colorjs.io';
import {useCallback, useId} from 'react';
import type {ReactNode} from 'react';

export function StorefrontStyle() {
  const updateAppearance = useBiolinkEditorStore(s => s.updateAppearance);
  const value = useBiolinkEditorStore(s => s.appearance?.btnConfig);

  const setValue = useCallback(
    (newValue: Partial<BiolinkAppearanceConfigBtnConfig>) => {
      updateAppearance({
        btnConfig: {
          ...value,
          ...newValue,
        },
      });
    },
    [value, updateAppearance],
  );

  return (
    <div className="flex flex-col gap-5">
      <StyleSelector value={value} onChange={setValue} />
      <RadiusSelector value={value} onChange={setValue} />
      <ShadowSelector value={value} onChange={setValue} />
      <ColorSelector />
    </div>
  );
}

interface StyleSelectorProps {
  value?: BiolinkAppearanceConfigBtnConfig;
  onChange: (newValue: BiolinkAppearanceConfigBtnConfig) => void;
}
function StyleSelector({value, onChange}: StyleSelectorProps) {
  const tint = value?.color || 'var(--color-primary)';
  const borderRadius = resolveBiolinkRadiusVariables({btnConfig: value})[
    '--be-radius-button'
  ];
  const selectedVariant = value?.variant ?? 'solid';

  return (
    <div>
      <h3 className={appearanceHeaderClassnames.h3}>
        <Trans message="Finish" />
      </h3>
      <div className="grid grid-cols-3 gap-2.5">
        <ButtonStyleItem
          label={<Trans message="Solid" />}
          active={selectedVariant === 'solid'}
          onClick={() => onChange({...value, variant: 'solid'})}
        >
          <span
            className="block h-5 w-full"
            style={{backgroundColor: tint, borderRadius}}
          />
        </ButtonStyleItem>
        <ButtonStyleItem
          label={<Trans message="Glass" />}
          active={selectedVariant === 'glass'}
          onClick={() => onChange({...value, variant: 'glass'})}
        >
          <span
            className="block h-5 w-full border border-border"
            style={{
              borderRadius,
              backgroundColor: `color-mix(in srgb, ${tint} 20%, transparent)`,
            }}
          />
        </ButtonStyleItem>
        <ButtonStyleItem
          label={<Trans message="Outline" />}
          active={selectedVariant === 'outline'}
          onClick={() => onChange({...value, variant: 'outline'})}
        >
          <span
            className="block h-5 w-full border-2"
            style={{borderColor: tint, borderRadius}}
          />
        </ButtonStyleItem>
      </div>
    </div>
  );
}

function RadiusSelector({value, onChange}: StyleSelectorProps) {
  const selectedValue = value?.radius ?? 'rounded-sm';
  return (
    <div>
      <h3 className={appearanceHeaderClassnames.h3}>
        <Trans message="Corner roundness" />
      </h3>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <ButtonStyleItem
          label={<Trans message="Square" />}
          active={selectedValue === 'rounded-none'}
          onClick={() => onChange({...value, radius: 'rounded-none'})}
        >
          <RoundnessPreview d="M4 20V4H20" />
        </ButtonStyleItem>
        <ButtonStyleItem
          label={<Trans message="Round" />}
          active={selectedValue === 'rounded-sm'}
          onClick={() => onChange({...value, radius: 'rounded-sm'})}
        >
          <RoundnessPreview d="M4 20V8C4 5.79086 5.79086 4 8 4H20" />
        </ButtonStyleItem>
        <ButtonStyleItem
          label={<Trans message="Rounder" />}
          active={selectedValue === 'rounded-lg'}
          onClick={() => onChange({...value, radius: 'rounded-lg'})}
        >
          <RoundnessPreview d="M4 20V12C4 7.58172 7.58172 4 12 4H20" />
        </ButtonStyleItem>
        <ButtonStyleItem
          label={<Trans message="Full" />}
          active={selectedValue === 'rounded-full'}
          onClick={() => onChange({...value, radius: 'rounded-full'})}
        >
          <RoundnessPreview d="M4 20C4 11.1634 11.1634 4 20 4" />
        </ButtonStyleItem>
      </div>
    </div>
  );
}

function RoundnessPreview({d}: {d: string}) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d={d}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShadowSelector({value, onChange}: StyleSelectorProps) {
  const selectedValue = value?.shadow ?? 'none';
  return (
    <div>
      <h3 className={appearanceHeaderClassnames.h3}>
        <Trans message="Shadow" />
      </h3>
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <ButtonStyleItem
          active={selectedValue === 'none'}
          onClick={() => onChange({...value, shadow: 'none'})}
        >
          <Trans message="None" />
        </ButtonStyleItem>
        <ButtonStyleItem
          active={selectedValue === 'soft'}
          onClick={() => onChange({...value, shadow: 'soft'})}
        >
          <Trans message="Soft" />
        </ButtonStyleItem>
        <ButtonStyleItem
          active={selectedValue === 'strong'}
          onClick={() => onChange({...value, shadow: 'strong'})}
        >
          <Trans message="Strong" />
        </ButtonStyleItem>
        <ButtonStyleItem
          active={selectedValue === 'hard'}
          onClick={() => onChange({...value, shadow: 'hard'})}
        >
          <Trans message="Hard" />
        </ButtonStyleItem>
      </div>
    </div>
  );
}

function ColorSelector() {
  const updateAppearance = useBiolinkEditorStore(s => s.updateAppearance);
  const btnConfig = useBiolinkEditorStore(s => s.appearance?.btnConfig);
  useIsDarkMode();
  const defaultButtonColor = resolveThemeColor('--be-primary', '#3b82f6');
  const defaultTextColor = resolveThemeColor(
    '--be-primary-foreground',
    '#ffffff',
  );
  // Cross-validate the pair without blocking saving: the storefront resolver
  // derives the missing side at render time, but a creator who sets both
  // sides to a failing combination should see that before publishing.
  const buttonRatio = measureContrastRatio(
    btnConfig?.color || defaultButtonColor,
    btnConfig?.textColor || defaultTextColor,
  );

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <ColorField
        className="w-full max-w-none"
        label={<Trans message="Button color" />}
        value={btnConfig?.color || defaultButtonColor}
        onChange={newValue => {
          updateAppearance({
            btnConfig: {
              ...btnConfig,
              color: newValue,
            },
          });
        }}
      />
      <ColorField
        className="w-full max-w-none"
        label={<Trans message="Button text color" />}
        value={btnConfig?.textColor || defaultTextColor}
        onChange={newValue => {
          updateAppearance({
            btnConfig: {
              ...btnConfig,
              textColor: newValue,
            },
          });
        }}
      />
      {buttonRatio !== null && buttonRatio < MIN_TEXT_CONTRAST ? (
        <p className="text-sm text-warning sm:col-span-2">
          <Trans
            message="Button text contrast is :ratio:1, below the :target:1 target — visitors may struggle to read the label. Adjust either color to raise it."
            values={{
              ratio: buttonRatio.toFixed(2),
              target: MIN_TEXT_CONTRAST.toFixed(1),
            }}
          />
        </p>
      ) : null}
    </div>
  );
}

function resolveThemeColor(variable: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;

  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(variable)
    .trim();

  try {
    return value
      ? new Color(value).to('srgb').toString({format: 'hex'})
      : fallback;
  } catch {
    return fallback;
  }
}

type ButtonStyleItemProps = {
  label?: ReactNode;
  children: ReactNode;
  active: boolean;
  onClick: () => void;
};

function ButtonStyleItem({
  label,
  children,
  active,
  onClick,
}: ButtonStyleItemProps) {
  const id = useId();
  return (
    <div
      className="group flex min-w-0 flex-col items-center gap-1.5"
      data-active={active}
    >
      <button
        id={id}
        aria-pressed={active}
        aria-labelledby={label ? `${id}-label` : undefined}
        onClick={active ? undefined : onClick}
        type="button"
        className={cn(
          'flex h-11 w-full cursor-pointer items-center justify-center rounded-card-sm border border-border bg-muted/40 p-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
          active &&
            'border-primary bg-primary/10 ring-1 ring-primary hover:bg-primary/15',
        )}
      >
        {children}
      </button>
      {label ? (
        <label
          htmlFor={id}
          className="w-full cursor-pointer text-center text-xs font-medium text-muted-foreground [overflow-wrap:anywhere] group-data-[active=true]:text-foreground"
          id={`${id}-label`}
        >
          {label}
        </label>
      ) : null}
    </div>
  );
}
