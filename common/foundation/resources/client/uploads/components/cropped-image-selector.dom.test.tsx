/**
 * @vitest-environment jsdom
 */
import {FileUploadProvider} from '@common/uploads/uploader/file-upload-provider';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {beforeEach, expect, test, vi} from 'vitest';
import {CroppedAvatar, CroppedImageSelector} from './cropped-image-selector';
import {loadCropEditor, type CropEditorModule} from './crop-editor-loader';
import type {ReactNode} from 'react';

vi.mock('./crop-editor-loader', () => ({loadCropEditor: vi.fn()}));
const loadEditor = vi.mocked(loadCropEditor);
const cropModule = {
  ImageCrop: ({children}: {children: ReactNode}) => <>{children}</>,
  ImageCropContent: () => <div>Crop controls ready</div>,
  ImageCropReset: ({children}: {children: ReactNode}) => <>{children}</>,
  ImageCropApply: ({children}: {children: ReactNode}) => <>{children}</>,
} as unknown as CropEditorModule;
beforeEach(() => { loadEditor.mockReset(); });

// Base UI's menu scroll area uses this browser API, absent in jsdom.
if (typeof Element.prototype.getAnimations !== 'function') {
  Element.prototype.getAnimations = () => [];
}

function renderSelector(value: string | null, showHint = true) {
  const client = new QueryClient({
    defaultOptions: {queries: {retry: false}, mutations: {retry: false}},
  });
  return render(
    <QueryClientProvider client={client}>
      <FileUploadProvider>
        <CroppedImageSelector
          value={value}
          onChange={() => {}}
          uploadType="linkImages"
          label="Cover image"
          showHint={showHint}
        />
      </FileUploadProvider>
    </QueryClientProvider>,
  );
}

test('sr-only file input carries the field label as its accessible name (A-04)', () => {
  const {container} = renderSelector('https://example.com/cover.jpg');

  const input = container.querySelector('input[type="file"]');
  expect(input).toBeTruthy();
  expect(input!.getAttribute('aria-label')).toBe('Cover image');
});

test('image menu trigger is named after the image it acts on (A-03)', () => {
  const {container} = renderSelector('https://example.com/cover.jpg');

  const trigger = container.querySelector('[data-slot="dropdown-trigger"]');
  expect(trigger).toBeTruthy();
  expect(trigger!.getAttribute('aria-label')).toBe('Cover image');
});

test('file input stays labelled when there is no image yet (A-04)', () => {
  const {container} = renderSelector(null);

  const input = container.querySelector('input[type="file"]');
  expect(input).toBeTruthy();
  expect(input!.getAttribute('aria-label')).toBe('Cover image');
  expect(container.querySelector('[data-slot="dropdown-trigger"]')).toBeNull();
});


test('showHint=false removes the inline upload requirements text', () => {
  const {container} = renderSelector(null, false);

  expect(container.textContent).not.toContain('JPG, PNG, or WebP');
});

test('filled avatar uses a compact camera badge whose menu preserves replace and remove', async () => {
  const onChange = vi.fn();
  const client = new QueryClient();
  const {container} = render(
    <QueryClientProvider client={client}>
      <FileUploadProvider>
        <CroppedAvatar
          value="https://example.com/avatar.jpg"
          onChange={onChange}
          uploadType="linkImages"
          label="Profile photo"
          className="size-22"
          showHint={false}
        />
      </FileUploadProvider>
    </QueryClientProvider>,
  );
  const trigger = within(container).getByRole('button', {name: 'Profile photo'});
  expect(trigger.closest('.absolute')?.classList.contains('-end-2')).toBe(true);
  expect(trigger.closest('.absolute')?.classList.contains('-bottom-2')).toBe(true);
  expect(trigger.classList.contains('size-11')).toBe(true);
  expect(trigger.querySelector('span.size-8 .lucide-camera')).not.toBeNull();
  fireEvent.click(trigger);
  expect(await screen.findByRole('menuitem', {name: 'Replace'})).toBeTruthy();
  fireEvent.click(screen.getByRole('menuitem', {name: 'Remove'}));
  expect(onChange).toHaveBeenCalledWith('');
});

test('non-avatar image keeps the existing overflow menu', () => {
  const {container} = renderSelector('https://example.com/cover.jpg');
  const trigger = within(container).getByRole('button', {name: 'Cover image'});
  expect(trigger.closest('.absolute')?.classList.contains('top-2')).toBe(true);
  expect(trigger.querySelector('.lucide-more-vertical, .lucide-ellipsis-vertical')).not.toBeNull();
  expect(trigger.querySelector('.lucide-camera')).toBeNull();
});

function selectImage(container: HTMLElement) {
  fireEvent.change(container.querySelector('input[type="file"]')!, {
    target: {files: [new File(['image'], 'cover.png', {type: 'image/png'})]},
  });
}

test('does not request the crop engine until a file is selected', async () => {
  let resolve!: (editor: CropEditorModule) => void;
  loadEditor.mockReturnValue(new Promise(done => { resolve = done; }));
  const {container} = renderSelector(null);
  expect(loadEditor).not.toHaveBeenCalled();
  selectImage(container);
  const dialog = await screen.findByRole('dialog', {name: 'Cover image'});
  expect(within(dialog).getByRole('status').textContent).toContain('Loading image editor');
  expect(loadEditor).toHaveBeenCalledTimes(1);
  await act(async () => { resolve(cropModule); });
  expect(await within(dialog).findByText('Crop controls ready')).toBeTruthy();
  expect(within(dialog).getByRole('button', {name: 'Apply crop'})).toBeTruthy();
});

test('a failed optional editor is cancellable and choosing again can recover', async () => {
  loadEditor.mockRejectedValueOnce(new Error('module unavailable')).mockResolvedValueOnce(cropModule);
  const {container} = renderSelector(null);
  selectImage(container);
  const dialog = await screen.findByRole('dialog', {name: 'Cover image'});
  expect((await within(dialog).findByRole('alert')).textContent).toContain('Could not load the image editor');
  fireEvent.click(within(dialog).getByRole('button', {name: 'Cancel'}));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  selectImage(container);
  expect(await screen.findByText('Crop controls ready')).toBeTruthy();
  expect(loadEditor).toHaveBeenCalledTimes(2);
});

test('closing a still-loading crop ignores its late response', async () => {
  let resolve!: (editor: CropEditorModule) => void;
  loadEditor.mockReturnValueOnce(new Promise(done => { resolve = done; })).mockResolvedValueOnce(cropModule);
  const {container} = renderSelector(null);
  selectImage(container);
  const dialog = await screen.findByRole('dialog', {name: 'Cover image'});
  fireEvent.click(within(dialog).getByRole('button', {name: 'Cancel'}));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await act(async () => { resolve(cropModule); });
  expect(screen.queryByText('Crop controls ready')).toBeNull();
  selectImage(container);
  expect(await screen.findByText('Crop controls ready')).toBeTruthy();
  expect(loadEditor).toHaveBeenCalledTimes(2);
});
