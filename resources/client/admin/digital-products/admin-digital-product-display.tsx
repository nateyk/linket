import {Badge} from '@shadcn/badge/badge';
import {Trans} from '@ui/i18n/trans';
import {BadgeCheckIcon, ClockIcon, FileIcon, XCircleIcon} from 'lucide-react';

export type AdminDigitalProductStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'draft'
  | 'archived';

export type AdminDigitalProduct = {
  id: number;
  title: string;
  description?: string | null;
  price_cents: number;
  currency: string;
  status: AdminDigitalProductStatus;
  rejection_reason?: string | null;
  review_requested_at?: string | null;
  has_pending_update?: boolean;
  update_reverts_on_rejection?: boolean;
  created_at?: string | null;
  creator?: {name: string; email: string};
  cover?: {url: string} | null;
  files?: Array<{id: number; name: string}>;
  reviews_count?: number;
  hidden_reviews_count?: number;
  type?: string;
};

export function looksLikeHtml(value: string) {
  return /<[a-z][\s\S]*>/i.test(value);
}

export function ProductTypeLabel({type}: {type?: string | null}) {
  switch (type) {
    case 'telegram_access': return <Trans message="Telegram access" />;
    case 'course': return <Trans message="Course" />;
    case 'ebook': return <Trans message="Ebook" />;
    case 'audio': return <Trans message="Audio" />;
    default: return <Trans message="Digital download" />;
  }
}

export function ProductStatusBadge({
  status,
  hasPendingUpdate = false,
}: {
  status: AdminDigitalProductStatus;
  hasPendingUpdate?: boolean;
}) {
  if (status === 'approved' && hasPendingUpdate) {
    return (
      <Badge variant="outline" className="border-border bg-muted font-medium text-foreground">
        <ClockIcon className="size-3.5" aria-hidden="true" />
        <Trans message="Updates pending" />
      </Badge>
    );
  }
  if (status === 'approved') {
    return (
      <Badge variant="positive" className="font-medium">
        <BadgeCheckIcon className="size-3.5" aria-hidden="true" />
        <Trans message="Approved" />
      </Badge>
    );
  }
  if (status === 'rejected') {
    return (
      <Badge variant="destructive" className="font-medium">
        <XCircleIcon className="size-3.5" aria-hidden="true" />
        <Trans message="Rejected" />
      </Badge>
    );
  }
  if (status === 'archived') {
    return <Badge variant="secondary" className="font-medium"><Trans message="Archived" /></Badge>;
  }
  if (status === 'draft') {
    return (
      <Badge variant="secondary" className="font-medium">
        <FileIcon className="size-3.5" aria-hidden="true" />
        <Trans message="Draft" />
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-border bg-muted font-medium text-foreground"
    >
      <ClockIcon className="size-3.5" aria-hidden="true" />
      <Trans message="Pending" />
    </Badge>
  );
}
