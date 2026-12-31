// @vitest-environment jsdom
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import type {CreationRichTextEditorProps} from './creation-rich-text-editor';
import {DeferredCreationRichTextEditor} from './deferred-creation-rich-text-editor';

const load = vi.hoisted(() => vi.fn());
vi.mock('./creation-rich-text-editor-loader', () => ({
  getCreationRichTextEditor: () => undefined,
  loadCreationRichTextEditor: load,
}));

function Editor({value, contentAttributes}: CreationRichTextEditorProps) {
  return <div {...contentAttributes} contentEditable suppressContentEditableWarning>{value}</div>;
}

function pending() {
  let resolve!: (editor: typeof Editor) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<typeof Editor>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, resolve, reject};
}

const props = {
  value: 'Saved description',
  onChange: vi.fn(),
  toolbarClassName: '',
  contentClassName: '',
  contentAttributes: {id: 'description', role: 'textbox', 'aria-label': 'Description'},
};

beforeEach(() => {
  load.mockReset();
  props.onChange.mockClear();
});
afterEach(() => vi.restoreAllMocks());

test('loading has an honest focus target and restores focus only to the requested editor', async () => {
  const request = pending();
  load.mockReturnValueOnce(request.promise);
  const {rerender} = render(<DeferredCreationRichTextEditor {...props} />);
  const fallback = document.getElementById('description')!;
  expect(fallback.getAttribute('contenteditable')).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('Loading description editor');
  fallback.focus();
  expect(document.activeElement).toBe(fallback);
  rerender(<DeferredCreationRichTextEditor {...props} value="Newest unsaved description" />);
  await act(async () => request.resolve(Editor));
  const editable = await screen.findByRole('textbox', {name: 'Description'});
  expect(editable.textContent).toBe('Newest unsaved description');
  await waitFor(() => expect(document.activeElement).toBe(editable));
  expect(props.onChange).not.toHaveBeenCalled();
});

test('a failed engine stays local; retry keeps the form and receives current value', async () => {
  const first = pending();
  const retry = pending();
  load.mockReturnValueOnce(first.promise).mockReturnValueOnce(retry.promise);
  const {rerender} = render(<>
    <input aria-label="Title" defaultValue="Unsaved title" />
    <DeferredCreationRichTextEditor {...props} />
  </>);
  const title = screen.getByRole('textbox', {name: 'Title'});
  title.focus();
  fireEvent.change(title, {target: {value: 'Updated title'}});
  await act(async () => first.reject(new Error('Offline')));
  expect(screen.getByRole('alert').textContent).toContain('Other fields are still available');
  expect((title as HTMLInputElement).value).toBe('Updated title');
  fireEvent.click(screen.getByRole('button', {name: 'Retry description editor'}));
  expect(load).toHaveBeenCalledTimes(2);
  rerender(<>
    <input aria-label="Title" defaultValue="Unsaved title" />
    <DeferredCreationRichTextEditor {...props} value="New description" />
  </>);
  title.focus();
  await act(async () => retry.resolve(Editor));
  expect((await screen.findByRole('textbox', {name: 'Description'})).textContent).toBe('New description');
  expect((title as HTMLInputElement).value).toBe('Updated title');
  expect(document.activeElement).toBe(title);
  expect(props.onChange).not.toHaveBeenCalled();
});
