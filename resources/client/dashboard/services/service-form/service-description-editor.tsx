import {DeferredCreationRichTextEditor} from '../../shared/deferred-creation-rich-text-editor';

/**
 * Rich description. The editor box wears field tokens (`rounded-input
 * border-input`), not card tokens: it is the Description field's control,
 * not a card nested inside the section.
 */
export function ServiceDescriptionEditor({
  value,
  onChange,
  label,
  invalid,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  invalid: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-input border border-input transition-colors focus-within:border-transparent focus-within:outline-2 focus-within:outline-solid focus-within:outline-ring">
      <DeferredCreationRichTextEditor
        value={value}
        onChange={onChange}
        contentAttributes={{
          id: 'description',
          role: 'textbox',
          'aria-label': label,
          'aria-multiline': 'true',
          'aria-invalid': String(invalid),
          ...(invalid ? {'aria-describedby': 'description-error'} : {}),
        }}
        toolbarClassName="no-scrollbar flex shrink-0 items-center gap-0.5 overflow-x-auto border-b px-1.5 py-1 text-muted-foreground"
        contentClassName="prose prose-sm min-h-[180px] max-w-none px-3 py-2.5 dark:prose-invert"
      />
    </div>
  );
}