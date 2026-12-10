import {CroppedCover} from '@common/uploads/components/cropped-image-selector';
import {Field} from '@shadcn/forms/field';
import {HookForm} from '@shadcn/forms/form/hook-form';
import {Input} from '@shadcn/forms/input/input';
import {Switch} from '@shadcn/forms/switch/switch';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {Trans} from '@ui/i18n/trans';
import {getAssetUrl} from '@ui/utils/urls/get-asset-url';
import {type UseFormReturn, useWatch} from 'react-hook-form';
import type {CreatorProfileForm} from './creator-profile-form-values';

export function CreatorSearchSettings({
  form,
}: {
  form: UseFormReturn<CreatorProfileForm>;
}) {
  const values = useWatch({control: form.control});
  const title = values.seo_title?.trim() || values.display_name;
  const summary = values.seo_description?.trim() || values.bio?.trim() ||
    values.profile_title || `${values.display_name} - Linket`;
  const image = values.seo_image || values.cover_url || '/images/linket-share.png';

  return (
    <details className="min-w-0 border-y py-3">
      <summary className="cursor-pointer text-sm font-semibold">
        <Trans message="Search and sharing" />
      </summary>
      <div className="mt-4 grid min-w-0 gap-4">
        <p className="text-sm text-muted-foreground">
          <Trans message="Leave these fields blank to use your public profile." />
        </p>
        <HookForm.Field name="seo_title">
          <Field.Label><Trans message="Search title" /></Field.Label>
          <Input maxLength={80} placeholder={values.display_name} />
          <Field.Error />
        </HookForm.Field>
        <HookForm.Field name="seo_description">
          <Field.Label><Trans message="Search description" /></Field.Label>
          <Textarea rows={3} maxLength={200} placeholder={values.bio} />
          <Field.Error />
        </HookForm.Field>
        <HookForm.Field name="seo_image">
          <Field.Label><Trans message="Sharing image" /></Field.Label>
          <CroppedCover
            className="w-full"
            label="Sharing image"
            value={values.seo_image || ''}
            aspect={1200 / 630}
            showHint={false}
            uploadType="linkImages"
            onChange={value => form.setValue('seo_image', value || '', {shouldDirty: true})}
          />
          <Field.Error />
        </HookForm.Field>
        <label className="grid gap-2 text-sm font-medium">
          <Trans message="Profile type for search engines" />
          <select
            className="h-10 w-full rounded-md border bg-background px-3 text-foreground"
            {...form.register('seo_entity')}
          >
            <option value="">Unspecified</option>
            <option value="Person">Individual</option>
            <option value="Organization">Organization</option>
          </select>
        </label>
        <HookForm.Field name="seo_noindex">
          <Field.Label><Trans message="Hide storefront from search engines" /></Field.Label>
          <Switch />
          <Field.Description>
            <Trans message="Visitors can still open your storefront. Product and service pages keep their own search settings." />
          </Field.Description>
          <Field.Error />
        </HookForm.Field>
        <div className="min-w-0 rounded-lg border p-3">
          <p className="mb-2 text-xs text-muted-foreground"><Trans message="Sharing preview" /></p>
          <img src={getAssetUrl(image)} alt="" loading="lazy" className="aspect-[1200/630] w-full rounded-md object-cover" />
          <p className="mt-2 break-words text-sm font-semibold">{title}</p>
          <p className="break-words text-sm text-muted-foreground">{summary}</p>
        </div>
      </div>
    </details>
  );
}
