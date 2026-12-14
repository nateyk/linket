import {createStoreOptions} from '@app/dashboard/stores/stores-queries';
import {useSelectedStoreId} from '@app/dashboard/stores/use-selected-store-id';
import {ShortUrlField} from '@app/dashboard/links/forms/short-url-field';
import {useDatatableRouteType} from '@app/dashboard/use-datatable-route-type';
import {CrupdateBiolinkBody} from '@app/gen/schemas/crupdate-biolink-body';
import {onFormQueryError} from '@common/http/errors/on-form-query-error';
import {parseApiError} from '@common/http/errors/parsed-api-error';
import {useNavigate} from '@common/ui/navigation/use-navigate';
import {useBootstrapDataStore} from '@ui/bootstrap-data/bootstrap-data-store';
import {useLinkFeatureStatus} from '@app/dashboard/upgrade/use-feature-status';
import {useControlledState} from '@react-stately/utils';
import {Button} from '@shadcn/button/button';
import {Dialog} from '@shadcn/dialog/dialog';
import {Field} from '@shadcn/forms/field';
import {HookForm} from '@shadcn/forms/form/hook-form';
import {Input} from '@shadcn/forms/input/input';
import {toast} from '@shadcn/toast/toast';
import {useMutation} from '@tanstack/react-query';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import {nanoid} from 'nanoid';
import {ReactElement, useEffect} from 'react';
import {useForm} from 'react-hook-form';

type Props = {
  children?: ReactElement<typeof Dialog.Trigger>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function CreateBiolinkDialog({
  children,
  open: propsOpen,
  onOpenChange: propsOnOpenChange,
}: Props) {
  const [open, setOpen] = useControlledState(
    propsOpen,
    false,
    propsOnOpenChange,
  );
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {children}
      <Dialog.Portal>
        <Dialog.Backdrop />
        <DialogContent onClose={() => setOpen(false)} />
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function defaultStorefrontSlug(
  user: {name: string | null; email: string} | null,
  selectedStoreId: number | null,
  minimumLength: number,
  maximumLength: number,
  forceRandom = false,
): string {
  const maxLength = Math.max(1, Math.floor(maximumLength));
  const minLength = Math.min(maxLength, Math.max(1, Math.floor(minimumLength)));
  const randomLength = Math.max(minLength, Math.min(6, maxLength));
  const randomSlug = () => nanoid(randomLength).replace(/_/g, '-');

  if (forceRandom || selectedStoreId !== null) return randomSlug();

  const candidates = [user?.name, user?.email?.split('@')[0]];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const slug = candidate
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, maxLength)
      .replace(/-+$/g, '');
    if (slug.length >= minLength) return slug;
  }

  return randomSlug();
}

function DialogContent({onClose}: {onClose: () => void}) {
  const {custom_domains, links} = useSettings();
  const {disabled: backHalfDisabled} = useLinkFeatureStatus('back_half');
  const minimumSlugLength = links?.back_half_min ?? 5;
  const maximumSlugLength = links?.back_half_max ?? 10;
  const user = useBootstrapDataStore(s => s.data?.user ?? null);
  const navigate = useNavigate();
  const {routeType} = useDatatableRouteType();
  const [selectedBiolinkId, setSelectedBiolinkId] = useSelectedStoreId();
  const form = useForm<CrupdateBiolinkBody>({
    defaultValues: {
      name: '',
      back_half: defaultStorefrontSlug(
        user,
        selectedBiolinkId,
        minimumSlugLength,
        maximumSlugLength,
      ),
      domain_id: custom_domains?.allow_all_option ? undefined : 0,
    },
  });
  const createBiolink = useMutation(createStoreOptions());

  useEffect(() => {
    if (!form.getFieldState('back_half').isDirty) {
      form.setValue(
        'back_half',
        defaultStorefrontSlug(
          user,
          selectedBiolinkId,
          minimumSlugLength,
          maximumSlugLength,
        ),
        {shouldDirty: false},
      );
    }
  }, [form, selectedBiolinkId, user, minimumSlugLength, maximumSlugLength]);

  const handleSubmit = (values: CrupdateBiolinkBody) => {
    createBiolink.mutate(values, {
      onSuccess: response => {
        toast.success(<Trans message="Storefront created" />);
        if (routeType === 'dashboard') {
          setSelectedBiolinkId(response.data.id);
        }
        navigate(`/${routeType}/stores/${response.data.id}`);
        onClose();
      },
      onError: err => {
        const parsedError = parseApiError(err);
        if (
          backHalfDisabled &&
          parsedError.status === 422 &&
          parsedError.errors.back_half
        ) {
          form.setValue(
            'back_half',
            defaultStorefrontSlug(
              user,
              selectedBiolinkId,
              minimumSlugLength,
              maximumSlugLength,
              true,
            ),
            {shouldDirty: false},
          );
          form.clearErrors('back_half');
          toast.error(
            <Trans message="That storefront URL could not be used. A new URL is ready; submit again." />,
          );
          return;
        }

        onFormQueryError(err, form);
      },
    });
  };

  return (
    <HookForm.Root form={form} onSubmit={handleSubmit}>
      <Dialog.Content className="sm:max-w-lg">
        <Dialog.Header>
          <Dialog.Title>
            <Trans message="Create storefront" />
          </Dialog.Title>
          <Dialog.Description>
            <Trans message="Choose a name and public URL for your storefront." />
          </Dialog.Description>
        </Dialog.Header>

        <Dialog.Body>
          <Field.Group>
            <HookForm.Field name="name">
              <Field.Label>
                <Trans message="Storefront name" />
              </Field.Label>
              <Input autoFocus required minLength={3} maxLength={100} />
              <Field.Error />
            </HookForm.Field>

            <ShortUrlField
              domainLabel={<Trans message="Domain" />}
              domainName="domain_id"
              backHalfName="back_half"
              storefront
            />
          </Field.Group>
        </Dialog.Body>

        <Dialog.Footer>
          <Dialog.CloseButton>
            <Trans message="Cancel" />
          </Dialog.CloseButton>
          <Button type="submit" disabled={createBiolink.isPending}>
            <Trans message="Create storefront" />
          </Button>
        </Dialog.Footer>
      </Dialog.Content>
    </HookForm.Root>
  );
}
