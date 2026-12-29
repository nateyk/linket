import {ReactNode} from 'react';

interface Props {
  id: string;
  title: ReactNode;
  titleSuffix?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}
export function AccountSettingsPanel({
  id,
  title,
  titleSuffix,
  children,
  actions,
}: Props) {
  return (
    <section
      id={id}
      className="mb-6 w-full min-w-0 overflow-hidden rounded-card border border-border bg-card text-card-foreground"
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/40 px-4 py-3 sm:px-6">
        <h2 className="min-w-0 text-base font-semibold">{title}</h2>
        {titleSuffix && <div className="ms-auto">{titleSuffix}</div>}
      </div>
      <div className="p-4 sm:p-6">{children}</div>
      {actions && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3 sm:px-6">
          {actions}
        </div>
      )}
    </section>
  );
}
