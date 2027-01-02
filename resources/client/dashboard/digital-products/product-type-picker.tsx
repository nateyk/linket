import {
  RadioGroup,
  RadioGroupItem,
} from '@shadcn/forms/radio-group/radio-group';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {
  BookIcon,
  DownloadIcon,
  GraduationCapIcon,
  HeadphonesIcon,
  SendIcon,
  type LucideIcon,
} from 'lucide-react';
import type {ReactNode} from 'react';

export type ProductType = 'digital' | 'ebook' | 'audio' | 'course';

export type SelectableProductType = ProductType | 'telegram_access';

type ProductTypeOption = {
  id: SelectableProductType;
  icon: LucideIcon;
  title: ReactNode;
  description: ReactNode;
  iconColor: string;
};

type ProductTypePickerProps =
  | {allowTelegramAccess?: false; value: ProductType | null; onValueChange: (value: ProductType | null) => void}
  | {allowTelegramAccess: true; value: SelectableProductType | null; onValueChange: (value: SelectableProductType | null) => void};

export function ProductTypePicker(props: ProductTypePickerProps) {
  const {value} = props;
  const {trans} = useTrans();
  const formats = getBootstrapData()?.product_file_formats;

  const PRODUCT_TYPES: ProductTypeOption[] = [
    {
      id: 'digital',
      icon: DownloadIcon,
      iconColor: 'text-primary',
      title: <Trans message="Digital product" />,
      description: <Trans message="Files and templates" />,
    },
    {
      id: 'ebook',
      icon: BookIcon,
      iconColor: 'text-amber-700 dark:text-amber-300',
      title: <Trans message="E-book" />,
      description: <Trans message="Books and comics" />,
    },
    {
      id: 'audio',
      icon: HeadphonesIcon,
      iconColor: 'text-purple-700 dark:text-purple-300',
      title: <Trans message="Audio" />,
      description: <Trans message="Music and podcasts" />,
    },
    {
      id: 'course',
      icon: GraduationCapIcon,
      iconColor: 'text-teal-700 dark:text-teal-300',
      title: <Trans message="Course" />,
      description: <Trans message="Online learning" />,
    },
  ];
  if (props.allowTelegramAccess && getBootstrapData()?.telegram_access_enabled) {
    PRODUCT_TYPES.push({id: 'telegram_access', icon: SendIcon, iconColor: 'text-primary',
      title: <Trans message="Telegram access" />, description: <Trans message="Paid private groups and channels" />});
  }

  return (
    <RadioGroup
      orientation="vertical"
      value={value ?? ''}
      onValueChange={next => {
        if (props.allowTelegramAccess) props.onValueChange(next as SelectableProductType);
        else if (next !== 'telegram_access') props.onValueChange(next as ProductType);
      }}
      aria-label={trans({message: 'Product type'})}
      className="grid w-full min-w-0 auto-rows-fr grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3"
    >
      {PRODUCT_TYPES.map(option => {
        const selected = value === option.id;
        const Icon = option.icon;
        const extensions = option.id === 'telegram_access' ? undefined : formats?.[option.id]?.extensions;
        const detail = option.id === 'course'
          ? (formats ? <Trans message="Lessons and videos" /> : null)
          : extensions?.map(extension => extension.toUpperCase()).join(' · ');

        return (
          <label
            key={option.id}
            className={cn(
              'flex min-h-16 min-w-0 cursor-pointer items-center gap-3 rounded-card border px-3 py-3 text-start whitespace-normal outline-none transition-[border-color,background-color] motion-reduce:transition-none has-[:focus-visible]:border-transparent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-ring',
              selected
                ? 'border-primary/60 bg-primary/5'
                : 'border-border/75 bg-card hover:border-foreground/20 hover:bg-muted/30',
            )}
          >
            <span
              aria-hidden="true"
              data-slot="product-type-icon"
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-xl bg-current/10 sm:size-11',
                option.iconColor,
              )}
            >
              <Icon className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span data-slot="product-type-title" className="text-base leading-5 font-semibold tracking-tight text-foreground">
                {option.title}
              </span>
              <span data-slot="product-type-description" className={selected && detail ? "sr-only" : "text-xs leading-4 text-muted-foreground"}>
                {option.description}
              </span>
              {detail && (
                <span data-slot="product-type-detail" className={selected ? "text-xs leading-4 text-primary" : "sr-only"}>
                  {detail}
                </span>
              )}
            </span>
            {/* One real radio, with keyboard focus on the enclosing option. */}
            <RadioGroupItem
              value={option.id}
              className="shrink-0 focus-visible:ring-0 focus-visible:ring-offset-0"
            />
          </label>
        );
      })}
    </RadioGroup>
  );
}
