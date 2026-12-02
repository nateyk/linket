import {Field} from '@shadcn/forms/field';
import {Input} from '@shadcn/forms/input/input';
import {Switch} from '@shadcn/forms/switch/switch';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {Trans} from '@ui/i18n/trans';
import {useId} from 'react';

import type {ProductSearchText} from './product-search-text';

type Props = {
  value: ProductSearchText;
  onChange: (value: ProductSearchText) => void;
  title: string;
  description: string;
  coverUrl: string;
  storefront?: {name: string; short_url?: string};
  productId?: number;
  errors?: Record<string, string>;
};

function plainText(value: string): string {
  return value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

export function ProductSearchSettings({
  value, onChange, title, description, coverUrl, storefront, productId, errors,
}: Props) {
  const id = useId();
  const fallbackTitle = [title.trim(), storefront?.name].filter(Boolean).join(' - ');
  const fallbackDescription = plainText(description) || fallbackTitle;
  const searchTitle = plainText(value.seoTitle) || fallbackTitle;
  const searchDescription = plainText(value.seoDescription) ||
    (fallbackDescription.length > 160 ? fallbackDescription.slice(0, 157) + '...' : fallbackDescription);
  const url = storefront?.short_url?.replace(/\/$/, '');
  const hasErrors = Boolean(errors?.seo_title || errors?.seo_description || errors?.seo_noindex);

  return (
    <details className="min-w-0 border-y py-3" open={hasErrors || undefined}>
      <summary className="cursor-pointer text-sm font-semibold">
        <Trans message="Search and sharing" />
      </summary>
      <div className="mt-4 grid min-w-0 gap-4">
        <p className="text-sm text-muted-foreground">
          <Trans message="Leave these fields blank to use your product details. Changes follow your product review settings." />
        </p>
        <Field.Root invalid={Boolean(errors?.seo_title)}>
          <Field.Label htmlFor={id + '-title'}><Trans message="Search title" /></Field.Label>
          <Input id={id + '-title'} value={value.seoTitle} maxLength={80}
            placeholder={fallbackTitle}
            onChange={e => onChange({...value, seoTitle: e.target.value})} />
          <Field.Description>{Array.from(value.seoTitle).length}/80</Field.Description>
          {errors?.seo_title && <Field.Error>{errors.seo_title}</Field.Error>}
        </Field.Root>
        <Field.Root invalid={Boolean(errors?.seo_description)}>
          <Field.Label htmlFor={id + '-description'}><Trans message="Search description" /></Field.Label>
          <Textarea id={id + '-description'} value={value.seoDescription} rows={3} maxLength={160}
            placeholder={fallbackDescription}
            onChange={e => onChange({...value, seoDescription: e.target.value})} />
          <Field.Description>{Array.from(value.seoDescription).length}/160</Field.Description>
          {errors?.seo_description && <Field.Error>{errors.seo_description}</Field.Error>}
        </Field.Root>
        <Field.Root invalid={Boolean(errors?.seo_noindex)}>
          <div className="flex items-center justify-between gap-3">
            <Field.Label htmlFor={id + '-noindex'} id={id + '-noindex-label'}>
              <Trans message="Hide this page from search engines" />
            </Field.Label>
            <Switch
              id={id + '-noindex'}
              checked={Boolean(value.seoNoindex)}
              aria-labelledby={id + '-noindex-label'}
              aria-describedby={id + '-noindex-description'}
              onCheckedChange={seoNoindex => onChange({...value, seoNoindex})}
            />
          </div>
          <Field.Description id={id + '-noindex-description'}>
            <Trans message="Anyone with the link can still open the published page. If review is required, the setting takes effect after approval." />
          </Field.Description>
          {errors?.seo_noindex && <Field.Error>{errors.seo_noindex}</Field.Error>}
        </Field.Root>
        <div className="grid min-w-0 gap-2 rounded-lg border p-3">
          <p className="text-xs text-muted-foreground"><Trans message="Search preview" /></p>
          {url && productId && <p className="break-all text-xs text-muted-foreground">{url}/products/{productId}</p>}
          <p className="break-words text-sm font-semibold text-primary">{searchTitle}</p>
          <p className="break-words text-sm text-muted-foreground">{searchDescription}</p>
        </div>
        <div className="min-w-0 rounded-lg border p-3">
          <p className="mb-2 text-xs text-muted-foreground"><Trans message="Sharing preview" /></p>
          <img src={coverUrl || '/images/linket-share.png'} alt="" loading="lazy" className="aspect-[1200/630] w-full rounded-md object-cover" />
          <p className="mt-2 break-words text-sm font-semibold">{searchTitle}</p>
          <p className="break-words text-sm text-muted-foreground">{searchDescription}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            <Trans message="Illustrative preview. Published results use the selected storefront and validated public cover; search and social platforms may display them differently." />
          </p>
        </div>
      </div>
    </details>
  );
}
