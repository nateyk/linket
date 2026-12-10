import {Field} from '@shadcn/forms/field';
import {Input} from '@shadcn/forms/input/input';
import {Switch} from '@shadcn/forms/switch/switch';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {Trans} from '@ui/i18n/trans';
import {useId} from 'react';
import {stripTags} from '@ui/utils/string/strip-tags';
import {getAssetUrl} from '@ui/utils/urls/get-asset-url';

import type {ProductSearchText} from './product-search-text';

type Props = {
  inputId?: string;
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
  return stripTags(value.replace(/<\/?(?:p|div|li|br|h[1-6])\b[^>]*>/gi, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export function ProductSearchSettings({
  inputId,
  value,
  onChange,
  title,
  description,
  coverUrl,
  storefront,
  productId,
  errors,
}: Props) {
  const generatedId = useId();
  const id = inputId ?? generatedId;
  const fallbackTitle = [title.trim(), storefront?.name]
    .filter(Boolean)
    .join(' - ');
  const fallbackDescription = plainText(description) || fallbackTitle;
  const searchTitle = plainText(value.seoTitle) || fallbackTitle;
  const defaultDescription =
    fallbackDescription.length > 160
      ? fallbackDescription.slice(0, 157) + '...'
      : fallbackDescription;
  const searchDescription =
    plainText(value.seoDescription) || defaultDescription;
  const url = storefront?.short_url?.replace(/\/$/, '');

  return (
    <div className="@container grid min-w-0 gap-4">
      <Field.Root invalid={Boolean(errors?.seo_title)}>
        <div className="flex items-center justify-between gap-2">
          <Field.Label htmlFor={id + '-title'}>
            <Trans message="Search title" />
          </Field.Label>
          <span className="text-xs tabular-nums text-muted-foreground">
            {Array.from(searchTitle).length}/80
          </span>
        </div>
        <Input
          id={id + '-title'}
          value={value.seoTitle}
          maxLength={80}
          placeholder={fallbackTitle}
          onChange={e => onChange({...value, seoTitle: e.target.value})}
        />
        {errors?.seo_title && <Field.Error>{errors.seo_title}</Field.Error>}
      </Field.Root>
      <Field.Root invalid={Boolean(errors?.seo_description)}>
        <div className="flex items-center justify-between gap-2">
          <Field.Label htmlFor={id + '-description'}>
            <Trans message="Search description" />
          </Field.Label>
          <span className="text-xs tabular-nums text-muted-foreground">
            {Array.from(searchDescription).length}/160
          </span>
        </div>
        <Textarea
          id={id + '-description'}
          value={value.seoDescription}
          rows={3}
          maxLength={160}
          placeholder={defaultDescription}
          onChange={e => onChange({...value, seoDescription: e.target.value})}
        />
        {errors?.seo_description && (
          <Field.Error>{errors.seo_description}</Field.Error>
        )}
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
          <Trans message="Anyone with the link can still open the published page." />
        </Field.Description>
        {errors?.seo_noindex && <Field.Error>{errors.seo_noindex}</Field.Error>}
      </Field.Root>
      <div className="grid min-w-0 items-start gap-3 @lg:grid-cols-2">
        <div className="grid min-w-0 gap-1.5 rounded-card-sm bg-muted/30 p-3 ring-1 ring-border/75">
          <p className="text-xs font-medium text-muted-foreground">
            <Trans message="Search preview" />
          </p>
          {url && productId && (
            <p className="text-xs break-all text-muted-foreground">
              {url}/products/{productId}
            </p>
          )}
          <p className="text-sm font-semibold break-words text-primary">
            {searchTitle}
          </p>
          <p className="line-clamp-3 text-xs break-words text-muted-foreground">
            {searchDescription}
          </p>
        </div>
        <div className="min-w-0 rounded-card-sm bg-muted/30 p-3 ring-1 ring-border/75">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            <Trans message="Sharing preview" />
          </p>
          <img
            src={getAssetUrl(coverUrl || '/images/linket-share.png')}
            alt=""
            loading="lazy"
            className="aspect-[1200/630] w-full rounded-card-xs object-cover"
          />
          <p className="mt-2 text-sm font-semibold break-words">
            {searchTitle}
          </p>
          <p className="line-clamp-2 text-xs break-words text-muted-foreground">
            {searchDescription}
          </p>
        </div>
      </div>
    </div>
  );
}
