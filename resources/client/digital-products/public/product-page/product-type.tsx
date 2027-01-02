import {Trans} from '@ui/i18n/trans';
import {
  BookOpenIcon,
  FileDownIcon,
  GraduationCapIcon,
  MusicIcon,
  SendIcon,
  type LucideIcon,
} from 'lucide-react';

export function productTypeIcon(type?: string): LucideIcon {
  if (type === 'telegram_access') return SendIcon;
  if (type === 'course') return GraduationCapIcon;
  if (type === 'ebook') return BookOpenIcon;
  if (type === 'audio') return MusicIcon;
  return FileDownIcon;
}

export function ProductTypeLabel({type}: {type?: string}) {
  if (type === 'telegram_access') return <Trans message="Telegram access" />;
  if (type === 'course') return <Trans message="Course" />;
  if (type === 'ebook') return <Trans message="Ebook" />;
  if (type === 'audio') return <Trans message="Audio" />;
  return <Trans message="Digital download" />;
}
