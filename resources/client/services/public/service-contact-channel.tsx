import {SiTelegram, SiWhatsapp} from '@icons-pack/react-simple-icons';
import {message} from '@ui/i18n/message';
import {GlobeIcon, MailIcon, PhoneIcon} from 'lucide-react';
import type {ServiceContactChannel} from './service-contact-links';

export const SERVICE_CONTACT_TYPES = {
  whatsapp: {
    name: message('WhatsApp'),
    label: message('WhatsApp number'),
    placeholder: '+251911234567',
    inputMode: 'tel',
  },
  telegram: {
    name: message('Telegram'),
    label: message('Telegram username'),
    placeholder: '@username',
    inputMode: 'text',
  },
  email: {
    name: message('Email'),
    label: message('Email address'),
    placeholder: 'hello@example.com',
    inputMode: 'email',
  },
  phone: {
    name: message('Phone'),
    label: message('Phone number'),
    placeholder: '+251911234567',
    inputMode: 'tel',
  },
  link: {
    name: message('Website'),
    label: message('Website URL'),
    placeholder: 'https://example.com',
    inputMode: 'url',
  },
} as const;

export const SERVICE_CONTACT_TYPE_KEYS = Object.keys(
  SERVICE_CONTACT_TYPES,
) as ServiceContactChannel['type'][];

export function ServiceContactIcon({
  type,
  className = 'size-4 shrink-0',
}: {
  type: ServiceContactChannel['type'];
  className?: string;
}) {
  const Icon = {
    whatsapp: SiWhatsapp,
    telegram: SiTelegram,
    email: MailIcon,
    phone: PhoneIcon,
    link: GlobeIcon,
  }[type];
  return (
    <Icon className={className} title="" aria-hidden="true" focusable="false" />
  );
}
