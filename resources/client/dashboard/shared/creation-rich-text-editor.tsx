import {useCurrentTextEditor} from '@common/text-editor/tiptap-editor-context';
import {useEffect, useRef} from 'react';
import {articleEditorTipTapExtensions} from '@common/article-editor/article-editor-tiptap-extensions';
import {ClearFormatButton} from '@common/text-editor/menubar/clear-format-button';
import {Divider} from '@common/text-editor/menubar/divider';
import {FontStyleButtons} from '@common/text-editor/menubar/font-style-buttons';
import {FormatDropdown} from '@common/text-editor/menubar/format-dropdown';
import {LinkButton} from '@common/text-editor/menubar/link-button';
import {ListButtons} from '@common/text-editor/menubar/list-buttons';
import {TiptapEditorContent} from '@common/text-editor/tiptap-editor-content';
import {TipTapEditorProvider} from '@common/text-editor/tiptap-editor-provider';

export interface CreationRichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  toolbarClassName: string;
  contentClassName: string;
  contentAttributes?: Record<string, string>;
  autoFocus?: false;
  /** Lesson forms receive sanitized content back after saving. */
  syncValue?: boolean;
}

function SyncControlledValue({value}: {value: string}) {
  const editor = useCurrentTextEditor();
  const previous = useRef(value);
  useEffect(() => {
    if (!editor || !editor.isEditable || value === previous.current) return;
    const current = editor.getHTML();
    const normalize = (html: string) => html === '<p></p>' ? '' : html;
    if (normalize(current) !== normalize(value)) editor.commands.setContent(value);
    previous.current = value;
  }, [editor, value]);
  return null;
}

// Kept out of the form entry graph: nothing about the basic fields,
// uploads or save actions depends on the editor engine being available.
export function CreationRichTextEditor({
  value, onChange, toolbarClassName, contentClassName, contentAttributes, syncValue,
}: CreationRichTextEditorProps) {
  return (
    <TipTapEditorProvider
      extensions={articleEditorTipTapExtensions}
      autoFocus={false}
      initialContent={value}
      onChange={onChange}
      contentAttributes={contentAttributes}
    >
      {syncValue && <SyncControlledValue value={value} />}
      <div className={toolbarClassName}>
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
      <TiptapEditorContent className={contentClassName} />
    </TipTapEditorProvider>
  );
}
