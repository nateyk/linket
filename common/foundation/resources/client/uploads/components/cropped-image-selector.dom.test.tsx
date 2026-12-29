/**
 * @vitest-environment jsdom
 */
import {FileUploadProvider} from '@common/uploads/uploader/file-upload-provider';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {fireEvent, render, screen, within} from '@testing-library/react';
import {expect, test, vi} from 'vitest';
import {CroppedAvatar, CroppedImageSelector} from './cropped-image-selector';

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
