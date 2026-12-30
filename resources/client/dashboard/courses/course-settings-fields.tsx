import {articleEditorTipTapExtensions} from '@common/article-editor/article-editor-tiptap-extensions';
import {ClearFormatButton} from '@common/text-editor/menubar/clear-format-button';
import {Divider} from '@common/text-editor/menubar/divider';
import {FontStyleButtons} from '@common/text-editor/menubar/font-style-buttons';
import {FormatDropdown} from '@common/text-editor/menubar/format-dropdown';
import {LinkButton} from '@common/text-editor/menubar/link-button';
import {ListButtons} from '@common/text-editor/menubar/list-buttons';
import {TiptapEditorContent} from '@common/text-editor/tiptap-editor-content';
import {TipTapEditorProvider} from '@common/text-editor/tiptap-editor-provider';
import {CroppedCover} from '@common/uploads/components/cropped-image-selector';
import {CreationCoverInput} from '../digital-products/creation-cover-input';
import {Button} from '@shadcn/button/button';
import {Field} from '@shadcn/forms/field';
import {Input} from '@shadcn/forms/input/input';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {useSortable} from '@ui/interactions/dnd/sortable/use-sortable';
import {cn} from '@ui/utils/cn';
import {GripVerticalIcon, XIcon} from 'lucide-react';
import {useId, useMemo, useRef, useState} from 'react';

function CourseSettingsDescriptionEditor({
  id,
  labelId,
  descriptionId,
  value,
  onChange,
  compact,
}: {
  id: string;
  labelId: string;
  descriptionId?: string;
  value: string;
  onChange: (value: string) => void;
  compact: boolean;
}) {
  const contentAttributes = useMemo(() => {
    const attributes: Record<string, string> = {
      id,
      role: 'textbox',
      'aria-labelledby': labelId,
      'aria-multiline': 'true',
    };
    if (descriptionId) attributes['aria-describedby'] = descriptionId;
    return attributes;
  }, [id, labelId, descriptionId]);

  return (
    <TipTapEditorProvider
      extensions={articleEditorTipTapExtensions}
      initialContent={value}
      onChange={onChange}
      contentAttributes={contentAttributes}
    >
      <div className="flex min-w-0 flex-col overflow-hidden rounded-input border border-input bg-background transition-colors focus-within:border-transparent focus-within:outline-2 focus-within:outline-solid focus-within:outline-ring">
        <div className={cn(
          'flex min-w-0 shrink-0 flex-wrap items-center gap-0.5 border-b border-border bg-muted/20 px-1.5 py-1 text-muted-foreground [&>button]:shrink-0',
          compact && 'max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:overscroll-x-contain',
        )}>
          <FormatDropdown />
          <Divider />
          <FontStyleButtons />
          <Divider />
          <ListButtons />
          <Divider />
          <LinkButton />
          <Divider />
          <ClearFormatButton />
        </div>
        <TiptapEditorContent className={cn(
          'prose prose-sm min-h-[180px] w-full min-w-0 max-w-[60ch] [overflow-wrap:anywhere] px-3 py-2.5 text-foreground',
          compact && 'min-h-28 sm:min-h-36',
        )} />
      </div>
    </TipTapEditorProvider>
  );
}

export function CourseSettingsDescriptionField({
  inputId,
  value,
  onChange,
  compact = false,
}: {
  inputId: string;
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}) {
  const editorId = `${inputId}-description`;
  const labelId = `${inputId}-description-label`;
  const descriptionId = `${inputId}-description-help`;

  return (
    <Field.Root className="min-w-0 gap-2">
      <Field.Label id={labelId} htmlFor={editorId} className="text-sm font-medium leading-5">
        <Trans message="Description" />
      </Field.Label>
      <CourseSettingsDescriptionEditor
        id={editorId}
        labelId={labelId}
        descriptionId={compact ? undefined : descriptionId}
        value={value}
        onChange={onChange}
        compact={compact}
      />
      {!compact && (
        <Field.Description id={descriptionId}>
          <Trans message="Summarize who the course is for and what learners will walk away with." />
        </Field.Description>
      )}
    </Field.Root>
  );
}

function SortableOutcomeItem({
  id,
  items,
  disabled,
  onSortEnd,
  children,
}: {
  id: string;
  items: string[];
  disabled: boolean;
  onSortEnd: (oldIndex: number, newIndex: number) => void;
  children: (dragHandleRef: React.RefObject<HTMLButtonElement | null>) => React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const {sortableProps, dragHandleRef} = useSortable({
    item: id,
    items,
    type: 'course-builder-outcomes',
    ref,
    disabled,
    onSortEnd,
  });

  return (
    <div ref={ref} {...sortableProps}>
      {children(dragHandleRef)}
    </div>
  );
}

function OutcomesChipList({
  inputId,
  outcomes,
  onChange,
  compact,
}: {
  inputId: string;
  outcomes: {id: string; text: string}[];
  onChange: (outcomes: {id: string; text: string}[]) => void;
  compact: boolean;
}) {
  const {trans} = useTrans();
  const [newOutcome, setNewOutcome] = useState('');
  const MAX_OUTCOMES = 8;

  const addOutcome = () => {
    if (!newOutcome.trim() || outcomes.length >= MAX_OUTCOMES) return;
    const newItem = { id: crypto.randomUUID(), text: newOutcome.trim() };
    onChange([...outcomes, newItem]);
    setNewOutcome('');
  };

  const removeOutcome = (id: string) => {
    onChange(outcomes.filter(item => item.id !== id));
  };

  const handleReorder = (oldIndex: number, newIndex: number) => {
    const newOutcomes = [...outcomes];
    const [removed] = newOutcomes.splice(oldIndex, 1);
    newOutcomes.splice(newIndex, 0, removed);
    onChange(newOutcomes);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Input
          id={inputId}
          className="min-w-0 flex-1"
          value={newOutcome}
          onChange={e => setNewOutcome(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              addOutcome();
            }
          }}
          placeholder={
            compact
              ? trans(message('e.g. Build a portfolio'))
              : trans(message('e.g. Build and launch your first course'))
          }
          disabled={outcomes.length >= MAX_OUTCOMES}
        />
        <Button
          type="button"
          onClick={addOutcome}
          disabled={!newOutcome.trim() || outcomes.length >= MAX_OUTCOMES}
        >
          <Trans message="Add" />
        </Button>
        {outcomes.length >= MAX_OUTCOMES && (
          <span className="w-full text-xs text-muted-foreground">
            <Trans message="Maximum of 8 outcomes reached" />
          </span>
        )}
      </div>
      {outcomes.length > 0 && (
        <div className="flex min-w-0 flex-wrap gap-2 [&>*]:max-w-full">
          {outcomes.map(item => (
            <SortableOutcomeItem
              key={item.id}
              id={item.id}
              items={outcomes.map(o => o.id)}
              disabled={false}
              onSortEnd={handleReorder}
            >
              {dragHandleRef => (
                <div className="flex min-w-0 items-center gap-1.5 rounded-card-sm border border-border bg-muted/30 px-2.5 py-1 text-sm">
                  <button
                    ref={dragHandleRef}
                    type="button"
                    aria-label="Reorder outcome"
                    className="shrink-0 cursor-grab text-muted-foreground hover:text-foreground"
                  >
                    <GripVerticalIcon className="size-3.5" />
                  </button>
                  <span className="min-w-0 [overflow-wrap:anywhere]">{item.text}</span>
                  <button
                    type="button"
                    onClick={() => removeOutcome(item.id)}
                    aria-label="Remove outcome"
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                </div>
              )}
            </SortableOutcomeItem>
          ))}
        </div>
      )}
    </div>
  );
}

export function CourseSettingsOutcomesField({
  outcomes,
  onChange,
  compact = false,
}: {
  outcomes: {id: string; text: string}[];
  onChange: (outcomes: {id: string; text: string}[]) => void;
  compact?: boolean;
}) {
  const inputId = useId();
  return (
    <Field.Root className="min-w-0 gap-2">
      <Field.Label htmlFor={inputId} className="text-sm font-medium leading-5">
        <Trans message="What you'll learn" />
      </Field.Label>
      <OutcomesChipList inputId={inputId} outcomes={outcomes} onChange={onChange} compact={compact} />
      {!compact && (
        <Field.Description>
          <Trans message="Add concise outcomes learners achieve by completing this course." />
        </Field.Description>
      )}
    </Field.Root>
  );
}

export function CourseSettingsCoverField({
  value,
  onChange,
  compact = false,
}: {
  value: string;
  onChange: (url: string, fileId: number | null) => void;
  compact?: boolean;
}) {
  const {trans} = useTrans();
  return (
    <Field.Root className="min-w-0 gap-2">
      <Field.Label className="text-sm font-medium leading-5">
        <Trans message="Cover image" />
      </Field.Label>
      {compact ? (
        <CreationCoverInput
          value={value}
          onChange={(url, entry) => onChange(url, entry?.id ?? null)}
          label={trans(message('Cover image'))}
        />
      ) : (
        <CroppedCover
          value={value}
          onChange={(url, entry) => onChange(url, entry?.id ?? null)}
          uploadType="linkImages"
          aspect={16 / 9}
          label={trans(message('Cover image'))}
        />
      )}
      {!compact && (
        <Field.Description>
          <Trans message="Shown on your course listing and Storefronts (16:9 recommended)." />
        </Field.Description>
      )}
    </Field.Root>
  );
}
