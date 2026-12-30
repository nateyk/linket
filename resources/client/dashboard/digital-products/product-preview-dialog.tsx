import {Dialog} from '@shadcn/dialog/dialog';
import {Button} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import type {ReactNode} from 'react';

export interface ProductPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  description?: ReactNode;
}

/**
 * A read-only, local preview of editor state. The passed buyer-facing
 * content must never expose private purchased file URLs or live checkout.
 */
export function ProductPreviewDialog({
  open,
  onOpenChange,
  children,
  description,
}: ProductPreviewDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content showCloseButton={false} className="fixed inset-0 m-0 h-dvh max-h-dvh w-screen max-w-none scale-100 gap-0 overflow-hidden rounded-none p-0 ring-0 sm:max-w-none">
          <Dialog.Header className="relative z-40 flex shrink-0 flex-row items-center justify-between gap-3 border-b bg-background px-4 py-3 text-foreground sm:px-6">
            <div className="min-w-0">
              <Dialog.Title><Trans message="Customer preview" /></Dialog.Title>
              <Dialog.Description className="mt-1 text-xs">
                {description ?? <Trans message="Preview only. Buying and downloading are unavailable here." />}
              </Dialog.Description>
            </div>
            <Dialog.CloseButton render={<Button variant="outline" className="min-h-11 shrink-0" />}>
              <Trans message="Close" />
            </Dialog.CloseButton>
          </Dialog.Header>
          <Dialog.Body className="relative mx-0 min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-0">
            {open && children}
          </Dialog.Body>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
