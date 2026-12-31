import type {CreationRichTextEditor} from './creation-rich-text-editor';

type EditorComponent = typeof CreationRichTextEditor;

let loaded: EditorComponent | undefined;
let pending: Promise<EditorComponent> | undefined;

export function getCreationRichTextEditor() {
  return loaded;
}

export function loadCreationRichTextEditor(): Promise<EditorComponent> {
  if (loaded) return Promise.resolve(loaded);
  if (!pending) {
    pending = import('./creation-rich-text-editor').then(
      module => (loaded = module.CreationRichTextEditor),
      error => {
        pending = undefined;
        throw error;
      },
    );
  }
  return pending;
}
