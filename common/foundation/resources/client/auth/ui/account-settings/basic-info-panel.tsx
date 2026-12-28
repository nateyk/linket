import {UpdateUserBody} from '@app/gen/schemas/update-user-body';
import {User} from '@app/gen/schemas/user';
import {UploadType} from '@app/site-config';
import {updateDetailsOptions} from '@common/auth/ui/account-settings/account-settings-queries';
import {AccountSettingsId} from '@common/auth/ui/account-settings/account-settings-sidenav';
import {onFormQueryError} from '@common/http/errors/on-form-query-error';
import {CroppedAvatar} from '@common/uploads/components/cropped-image-selector';
import {FileUploadProvider} from '@common/uploads/uploader/file-upload-provider';
import {Button} from '@shadcn/button/button';
import {Field} from '@shadcn/forms/field';
import {HookForm} from '@shadcn/forms/form/hook-form';
import {Input} from '@shadcn/forms/input/input';
import {toast} from '@shadcn/toast/toast';
import {useMutation} from '@tanstack/react-query';
import {Avatar} from '@ui/avatar/avatar';
import {Trans} from '@ui/i18n/trans';
import {message} from '@ui/i18n/message';
import {useTrans} from '@ui/i18n/use-trans';
import {AtSignIcon} from 'lucide-react';
import {useId, useState} from 'react';
import {useForm} from 'react-hook-form';
import {AccountSettingsPanel} from './account-settings-panel';

interface Props {
  user: User;
}
export function BasicInfoPanel({user}: Props) {
  const formId = useId();
  const form = useForm<UpdateUserBody>({
    defaultValues: {
      name: user.name || '',
      image: user.image,
    },
  });
  const updateDetails = useMutation(updateDetailsOptions(user.id));

  const handleUpdateDetails = (value: UpdateUserBody) => {
    updateDetails.mutate(value, {
      onSuccess: () => {
        form.reset({
          ...form.getValues(),
          ...value,
        });
        toast.success(<Trans message="Updated account details" />);
      },
      onError: r => onFormQueryError(r, form),
    });
  };

  return (
    <AccountSettingsPanel
      id={AccountSettingsId.AccountDetails}
      title={<Trans message="Update name and profile image" />}
      actions={
        <Button
          type="submit"
          variant="default"
          color="primary"
          size="sm"
          form={formId}
          disabled={
            updateDetails.isPending ||
            !form.formState.isValid ||
            !form.formState.isDirty
          }
        >
          <Trans message="Save changes" />
        </Button>
      }
    >
      <HookForm.Root
        form={form}
        className="flex flex-col gap-6 lg:flex-row lg:items-start"
        onSubmit={handleUpdateDetails}
        id={formId}
      >
        <AvatarSelector user={user} />
        <div className="min-w-0 flex-1">
          <div className="mb-4 flex items-center gap-1 text-muted-foreground">
            <AtSignIcon className="size-5 shrink-0" />
            <span className="min-w-0 wrap-anywhere">{user.email}</span>
          </div>
          <HookForm.Field name="name">
            <Field.Label>
              <Trans message="Name" />
            </Field.Label>
            <Input />
            <Field.Error />
          </HookForm.Field>
        </div>
      </HookForm.Root>
    </AccountSettingsPanel>
  );
}

interface AvatarManagerProps {
  user: {
    id: User['id'];
    image?: User['image'];
    name: User['name'];
  };
}
function AvatarSelector({user}: AvatarManagerProps) {
  const {trans} = useTrans();
  const [value, setValue] = useState(user.image);
  const updateAvatar = useMutation(updateDetailsOptions(user.id));
  return (
    <FileUploadProvider>
      <div className="flex w-full flex-col items-start gap-3 lg:w-56 lg:shrink-0">
        <CroppedAvatar
          value={value ?? null}
          uploadType={UploadType.avatars}
          aspect={1}
          className="size-22.5 shrink-0"
          label={trans(message('Profile image'))}
          placeholderIcon={
            <Avatar label={user.name} size="size-full text-2xl" circle />
          }
          onChange={(_, entry) => {
            setValue(entry?.url);
            updateAvatar.mutate({
              image: entry?.url ?? null,
              image_entry_id: entry?.id ?? null,
            });
          }}
        />
      </div>
    </FileUploadProvider>
  );
}
