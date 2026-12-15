import {Settings} from '@ui/settings/settings';
import {expect, test, vi} from 'vitest';
import {createFileUploadStore} from './file-upload-store';
import {startUploading} from './start-uploading';

vi.mock('./start-uploading', () => ({
  startUploading: vi.fn(),
}));

test('starts each queued file once when files are added back to back', () => {
  const pendingStarts: Array<() => void> = [];
  vi.mocked(startUploading).mockImplementation(
    () =>
      new Promise(resolve => {
        pendingStarts.push(() => resolve(null));
      }),
  );

  const store = createFileUploadStore({
    settings: {base_url: '', uploading: {}} as Settings,
  });
  const uploadOptions = {
    uploadType: 'digitalProductFiles' as const,
    restrictions: {allowedFileTypes: ['application/pdf']},
  };
  const file = (name: string) =>
    ({
      name,
      size: 1,
      type: 'application/pdf',
      lastModified: 1,
      webkitRelativePath: '',
    }) as File;

  store.getState().uploadSingle(file('first.pdf'), uploadOptions);
  store.getState().uploadSingle(file('second.pdf'), uploadOptions);

  expect(vi.mocked(startUploading)).toHaveBeenCalledTimes(2);
  expect(
    vi.mocked(startUploading).mock.calls.map(([upload]) => upload.file.name),
  ).toEqual(['first.pdf', 'second.pdf']);

  pendingStarts.forEach(finish => finish());
});

