import {Button} from '@shadcn/button/button';
import {Input} from '@shadcn/forms/input/input';
import {Select} from '@shadcn/forms/select/select';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {PlusIcon, Trash2Icon} from 'lucide-react';
import {
  SERVICE_CONTACT_TYPES,
  SERVICE_CONTACT_TYPE_KEYS,
  ServiceContactIcon,
} from '@app/services/public/service-contact-channel';
import {contactChannelHref} from '@app/services/public/service-contact-links';
import {ServiceFormField} from './service-form-field';
import {useRepeaterFocus} from './use-repeater-focus';
import type {
  ServiceContactChannelType,
  ServiceFormContactChannel,
} from '../service-form-state';

export const SERVICE_CONTACT_CHANNELS_MAX = 6;

export function ServiceContactChannelsField({
  channels,
  errors,
  onChange,
}: {
  channels: ServiceFormContactChannel[];
  errors: Record<string, string>;
  onChange: (channels: ServiceFormContactChannel[]) => void;
}) {
  const atLimit = channels.length >= SERVICE_CONTACT_CHANNELS_MAX;
  const {addButtonRef, focusNext} = useRepeaterFocus(channels.length);
  const update = (index: number, patch: Partial<ServiceFormContactChannel>) => {
    onChange(
      channels.map((item, i) => (i === index ? {...item, ...patch} : item)),
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-xs leading-5 text-muted-foreground">
        <Trans message="Let people reach you without sending a form." />
      </p>
      {channels.map((channel, index) => (
        <ContactChannelRow
          key={index}
          channel={channel}
          index={index}
          errors={errors}
          onUpdate={patch => update(index, patch)}
          onRemove={() => {
            focusNext(
              channels.length > 1
                ? `contact_channels.${Math.min(index, channels.length - 2)}.type`
                : '',
            );
            onChange(channels.filter((_, i) => i !== index));
          }}
        />
      ))}
      <Button
        ref={addButtonRef}
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 self-start"
        disabled={atLimit}
        onClick={() => {
          if (atLimit) return;
          focusNext(`contact_channels.${channels.length}.type`);
          const type =
            SERVICE_CONTACT_TYPE_KEYS.find(
              type => !channels.some(channel => channel.type === type),
            ) ?? 'whatsapp';
          onChange([...channels, {type, label: '', value: ''}]);
        }}
      >
        <PlusIcon data-icon="inline-start" />
        <Trans message="Add contact button" />
      </Button>
      {atLimit && (
        <p className="text-xs leading-5 text-muted-foreground">
          <Trans
            message="Maximum :count contact buttons reached."
            values={{count: SERVICE_CONTACT_CHANNELS_MAX}}
          />
        </p>
      )}
    </div>
  );
}

function ContactChannelRow({
  channel,
  index,
  errors,
  onUpdate,
  onRemove,
}: {
  channel: ServiceFormContactChannel;
  index: number;
  errors: Record<string, string>;
  onUpdate: (patch: Partial<ServiceFormContactChannel>) => void;
  onRemove: () => void;
}) {
  const {trans} = useTrans();
  const href = contactChannelHref(channel);
  const meta = SERVICE_CONTACT_TYPES[channel.type];
  const prefix = `contact_channels.${index}`;
  const invalid = Boolean(channel.value.trim() && !href);
  return (
    <fieldset className="min-w-0 space-y-3 border-b border-border pb-3">
      <legend className="sr-only">
        <Trans message="Contact button :number" values={{number: index + 1}} />
      </legend>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <ServiceContactIcon type={channel.type} />
          {trans(meta.name)}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 text-muted-foreground hover:text-destructive"
          aria-label={trans({
            message: 'Remove contact button :number',
            values: {number: index + 1},
          })}
          onClick={onRemove}
        >
          <Trash2Icon />
        </Button>
      </div>
      <ServiceFormField
        name={`${prefix}.type`}
        label={trans({message: 'Type'})}
        error={errors[`${prefix}.type`]}
      >
        <Select.Root
          value={channel.type}
          onValueChange={value => {
            if (value) onUpdate({type: value as ServiceContactChannelType});
          }}
        >
          <Select.Trigger
            id={`${prefix}.type`}
            className="min-h-11 w-full"
            aria-invalid={!!errors[`${prefix}.type`]}
          >
            <Select.Value>
              <ServiceContactIcon type={channel.type} />
              {trans(meta.name)}
            </Select.Value>
          </Select.Trigger>
          <Select.Content>
            {SERVICE_CONTACT_TYPE_KEYS.map(type => (
              <Select.Item key={type} value={type} className="min-h-11">
                <ServiceContactIcon type={type} />
                {trans(SERVICE_CONTACT_TYPES[type].name)}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </ServiceFormField>
      <ServiceFormField
        name={`${prefix}.value`}
        label={trans(meta.label)}
        error={errors[`${prefix}.value`]}
      >
        <Input
          id={`${prefix}.value`}
          className="min-h-11"
          value={channel.value}
          maxLength={300}
          inputMode={meta.inputMode}
          autoCapitalize="none"
          autoCorrect="off"
          onChange={event => onUpdate({value: event.target.value})}
          placeholder={meta.placeholder}
          aria-invalid={invalid || !!errors[`${prefix}.value`]}
          aria-describedby={
            invalid && !errors[`${prefix}.value`] ? `${prefix}.hint` : undefined
          }
        />
      </ServiceFormField>
      {invalid && !errors[`${prefix}.value`] && (
        <p id={`${prefix}.hint`} className="text-xs text-destructive">
          <Trans message="This value will not produce a valid link yet." />
        </p>
      )}
      <ServiceFormField
        name={`${prefix}.label`}
        label={trans({message: 'Button label'})}
        error={errors[`${prefix}.label`]}
        trailing={
          <span className="text-xs text-muted-foreground">
            <Trans message="Optional" />
          </span>
        }
      >
        <Input
          id={`${prefix}.label`}
          className="min-h-11"
          value={channel.label}
          maxLength={60}
          onChange={event => onUpdate({label: event.target.value})}
          placeholder={trans(meta.name)}
        />
      </ServiceFormField>
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">
          <Trans message="Preview" />
        </p>
        <div
          className={cn(
            'flex min-h-11 w-full min-w-0 items-center gap-2 rounded-button border border-border px-3 py-2 text-sm font-medium',
            !href && 'text-muted-foreground',
          )}
        >
          <ServiceContactIcon type={channel.type} />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {channel.label.trim() || trans(meta.name)}
          </span>
        </div>
      </div>
    </fieldset>
  );
}
