import {
  RadioGroup,
  RadioGroupItem,
} from '@shadcn/forms/radio-group/radio-group';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {GiftIcon, CreditCardIcon, type LucideIcon} from 'lucide-react';
import type {ReactNode} from 'react';
import type {BillingMode} from './product-create-flow';
import {getProductPricePolicy} from './product-price-policy';
import {OptionRowContent} from './option-row';

type BillingModeOption = {
  id: BillingMode;
  icon: LucideIcon;
  title: ReactNode;
  description: ReactNode;
};

interface BillingModePickerProps {
  value: BillingMode | null;
  onValueChange: (value: BillingMode | null) => void;
  compact?: boolean;
}

export function BillingModePicker({
  value,
  onValueChange,
  compact = false,
}: BillingModePickerProps) {
  const {trans} = useTrans();
  // Free access is a platform policy, not a free choice: when the server
  // disables free products, the option is shown disabled with the reason
  // (a legacy free product keeps its selected, disabled option visible).
  const freeAllowed = getProductPricePolicy().freeProductsAllowed;

  // Titles avoid bare "Free" — that word names the subscription tier.
  // This step is buyer price only, not plan entitlement.
  const BILLING_MODES: BillingModeOption[] = [
    {
      id: 'free',
      icon: GiftIcon,
      title: <Trans message="Free access" />,
      description: freeAllowed ? (
        <Trans message="Buyers pay nothing." />
      ) : (
        <Trans message="Free products are not allowed on this platform." />
      ),
    },
    {
      id: 'paid',
      icon: CreditCardIcon,
      title: <Trans message="Paid" />,
      description: <Trans message="One-time price in ETB." />,
    },
  ];

  return (
    <RadioGroup
      orientation="vertical"
      value={value ?? ''}
      onValueChange={next => onValueChange(next as BillingMode)}
      aria-label={trans({message: 'Billing mode'})}
      className="flex w-full min-w-0 flex-col gap-2"
    >
      {BILLING_MODES.map(option => {
        const disabled = option.id === 'free' && !freeAllowed;
        return (
        <label
          key={option.id}
          className={cn(
            'flex w-full shrink-0 cursor-pointer items-center justify-start gap-3 rounded-card-sm border px-3 py-2.5 text-start whitespace-normal outline-none transition-[border-color,background-color] has-[:focus-visible]:border-transparent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-ring',
            compact && 'min-h-11 gap-2.5 py-1.5',
            disabled && 'cursor-not-allowed opacity-50',
            value === option.id
              ? 'border-primary/60 bg-primary/5'
              : 'border-border/75 bg-card hover:border-foreground/20 hover:bg-muted/30',
          )}
        >
          <OptionRowContent
            icon={option.icon}
            title={option.title}
            description={option.description}
            checked={value === option.id}
            compact={compact}
          />
          {/* The real radio is the row's single visible indicator (no drawn
              twin). Its own focus ring is suppressed — the card outline is
              the one focus treatment (T1). */}
          <RadioGroupItem
            value={option.id}
            disabled={disabled}
            className="focus-visible:ring-0 focus-visible:ring-offset-0"
          />
        </label>
        );
      })}
    </RadioGroup>
  );
}
