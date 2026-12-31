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
}

// Kept out of the form entry graph: nothing about the basic fields,
// uploads or save actions depends on the editor engine being available.
export function CreationRichTextEditor({
  value, onChange, toolbarClassName, contentClassName, contentAttributes, autoFocus,
}: CreationRichTextEditorProps) {
  return (
    <TipTapEditorProvider
      extensions={articleEditorTipTapExtensions}
      autoFocus={autoFocus}
      initialContent={value}
      onChange={onChange}
      contentAttributes={contentAttributes}
    >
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
