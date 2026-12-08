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
  type LucideIcon,
} from 'lucide-react';
import type {ReactNode} from 'react';

export type ProductType = 'digital' | 'ebook' | 'audio' | 'course';

type ProductTypeOption = {
  id: ProductType;
  icon: LucideIcon;
  title: ReactNode;
  description: ReactNode;
  iconColor: string;
};

interface ProductTypePickerProps {
  value: ProductType | null;
  onValueChange: (value: ProductType | null) => void;
}

export function ProductTypePicker({
  value,
  onValueChange,
}: ProductTypePickerProps) {
  const {trans} = useTrans();
  const formats = getBootstrapData()?.product_file_formats;

  const PRODUCT_TYPES: ProductTypeOption[] = [
    {
      id: 'digital',
      icon: DownloadIcon,
      iconColor: 'text-primary',
      title: <Trans message="Digital product" />,
      description: <Trans message="Downloads and streaming." />,
    },
    {
      id: 'ebook',
      icon: BookIcon,
      iconColor: 'text-amber-700 dark:text-amber-300',
      title: <Trans message="E-book" />,
      description: <Trans message="Books and comics (PDF or EPUB)." />,
    },
    {
      id: 'audio',
      icon: HeadphonesIcon,
      iconColor: 'text-purple-700 dark:text-purple-300',
      title: <Trans message="Audio" />,
      description: <Trans message="Music, podcasts and recordings." />,
    },
    {
      id: 'course',
      icon: GraduationCapIcon,
      iconColor: 'text-teal-700 dark:text-teal-300',
      title: <Trans message="Course" />,
      description: (
        <Trans message="Chapters, lessons and video." />
      ),
    },
  ];

  return (
    <RadioGroup
      orientation="vertical"
      value={value ?? ''}
      onValueChange={next => onValueChange(next as ProductType)}
      aria-label={trans({message: 'Product type'})}
      className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3"
    >
      {PRODUCT_TYPES.map(option => {
        const selected = value === option.id;
        const Icon = option.icon;
        const hint =
          option.id === 'course' || option.id === 'ebook'
            ? undefined
            : formats?.[option.id]?.hint;

        return (
          <label
            key={option.id}
            className={cn(
              'flex min-h-16 min-w-0 cursor-pointer items-start gap-2.5 rounded-card-sm border px-3 py-3 text-start whitespace-normal outline-none transition-[border-color,background-color] motion-reduce:transition-none has-[:focus-visible]:border-transparent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-ring',
              selected
                ? 'border-primary/60 bg-primary/5'
                : 'border-border/75 bg-card hover:border-foreground/20 hover:bg-muted/30',
            )}
          >
            <span
              aria-hidden="true"
              data-slot="product-type-icon"
              className={cn(
                'flex size-7 shrink-0 items-center justify-center',
                option.iconColor,
              )}
            >
              <Icon className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-sm leading-5 font-semibold text-foreground">
                {option.title}
              </span>
              <span className="text-xs leading-4 text-muted-foreground">
                {option.description}
              </span>
              {hint && (
                <span className="text-xs leading-4 text-muted-foreground">
                  {hint}
                </span>
              )}
            </span>
            {/* One real radio, with keyboard focus on the enclosing option. */}
            <RadioGroupItem
              value={option.id}
              className="mt-1 shrink-0 focus-visible:ring-0 focus-visible:ring-offset-0"
            />
          </label>
        );
      })}
    </RadioGroup>
  );
}
