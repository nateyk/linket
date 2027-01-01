import {Button} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import type {CreationRichTextEditorProps} from './creation-rich-text-editor';
import {
  getCreationRichTextEditor,
  loadCreationRichTextEditor,
} from './creation-rich-text-editor-loader';

// The fallback is an honest, named status rather than a fake text field.
// Its ID is the same as the eventual editable control so a service's
// server-validation focus remains reachable during a slow download.
export function DeferredCreationRichTextEditor({
  lessonEditor = false, ...props
}: CreationRichTextEditorProps & {lessonEditor?: boolean}) {
  const {trans} = useTrans();
  const [Editor, setEditor] = useState(() => getCreationRichTextEditor());
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);
  const transferFocus = useRef(false);

  useEffect(() => {
    if (Editor) return;
    let active = true;
    loadCreationRichTextEditor().then(
      Component => {
        if (!active) return;
        transferFocus.current = Boolean(
          fallbackRef.current?.contains(document.activeElement),
        );
        setEditor(() => Component);
      },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [Editor, attempt]);

  useLayoutEffect(() => {
    if (!Editor || !transferFocus.current) return;
    transferFocus.current = false;
    const deadline = performance.now() + 500;
    let frame: number;
    const focusEditor = () => {
      // The focused placeholder has been removed. Never take focus away
      // from another form field the creator moved to in the meantime.
      if (document.activeElement !== document.body) return;
      const control = rootRef.current?.querySelector<HTMLElement>(
        '[contenteditable="true"]',
      );
      if (control && !control.closest('[inert]')) {
        control.focus();
      } else if (performance.now() < deadline) {
        frame = requestAnimationFrame(focusEditor);
      }
    };
    frame = requestAnimationFrame(focusEditor);
    return () => cancelAnimationFrame(frame);
  }, [Editor]);

  const attrs = props.contentAttributes;
  return (
    <div ref={rootRef} className="contents">
      {Editor ? <Editor {...props} /> : (
        <>
          <div
            aria-hidden="true"
            className="h-9 border-b border-border/60 bg-muted/25"
          />
          <div
            ref={fallbackRef}
            id={attrs?.id}
            tabIndex={0}
            role="group"
            aria-label={attrs?.['aria-label'] ?? trans({message: lessonEditor ? 'Lesson content' : 'Description'})}
            aria-labelledby={attrs?.['aria-labelledby']}
            aria-describedby={attrs?.['aria-describedby']}
            aria-invalid={attrs?.['aria-invalid'] === 'true' || undefined}
            className={props.contentClassName}
          >
            {failed ? (
              <div className="flex flex-col items-start gap-2">
                <span role="alert" className="text-sm text-muted-foreground">
                  <Trans message={lessonEditor
                    ? 'Could not load the lesson editor. Other fields are still available.'
                    : 'Could not load the description editor. Other fields are still available.'} />
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    fallbackRef.current?.focus();
                    setFailed(false);
                    setAttempt(value => value + 1);
                  }}
                >
                  <Trans message={lessonEditor ? 'Retry lesson editor' : 'Retry description editor'} />
                </Button>
              </div>
            ) : (
              <span role="status" className="text-sm text-muted-foreground">
                <Trans message={lessonEditor ? 'Loading lesson editor…' : 'Loading description editor…'} />
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
