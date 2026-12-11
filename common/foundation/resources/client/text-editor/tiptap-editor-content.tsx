import {EditorContent} from '@tiptap/react';
import type {ComponentProps} from 'react';
import {useCurrentTextEditor} from './tiptap-editor-context';

type Props = Omit<ComponentProps<typeof EditorContent>, 'editor'>;

export function TiptapEditorContent({className = 'contents', ...props}: Props) {
  const editor = useCurrentTextEditor();
  return <EditorContent editor={editor} className={className} {...props} />;
}
