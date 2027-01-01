import {Button} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {useEffect, useState, type ComponentProps} from 'react';
import type {CreatorAboutEditor} from './creator-about-editor';

type Editor = typeof CreatorAboutEditor;
type Props = ComponentProps<Editor>;

let editor: Editor | undefined;
let request: Promise<Editor> | undefined;

function loadAboutEditor() {
  if (editor) return Promise.resolve(editor);
  if (!request) {
    request = import('./creator-about-editor').then(
      module => {
        editor = module.CreatorAboutEditor;
        request = undefined;
        return editor;
      },
      error => {
        request = undefined;
        throw error;
      },
    );
  }
  return request;
}

/** The Content, Appearance and SEO tabs do not need TipTap. Load it only
 * when About is opened, without resetting the persisted form draft. */
export function DeferredCreatorAboutEditor(props: Props) {
  const [Editor, setEditor] = useState(() => editor);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (Editor) return;
    let active = true;
    loadAboutEditor().then(
      component => { if (active) setEditor(() => component); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [Editor, attempt]);

  if (Editor) return <Editor {...props} />;
  return (
    <div className="overflow-hidden rounded-input border border-input bg-background">
      <div className="h-9 border-b bg-muted/20" aria-hidden="true" />
      <div className="flex min-h-52 flex-col items-start gap-2 px-3.5 py-3 text-sm text-muted-foreground">
        {failed ? (
          <>
            <p role="alert"><Trans message="Could not load the About editor. Your existing content is unchanged." /></p>
            <Button type="button" variant="outline" size="sm" onClick={() => {
              setFailed(false);
              setAttempt(value => value + 1);
            }}>
              <Trans message="Retry About editor" />
            </Button>
          </>
        ) : (
          <p role="status"><Trans message="Loading About editor…" /></p>
        )}
      </div>
    </div>
  );
}
