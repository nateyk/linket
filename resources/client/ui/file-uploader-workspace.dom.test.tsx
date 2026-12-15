/** @vitest-environment jsdom */
import {FileUploadContext} from '@common/uploads/uploader/file-upload-provider';
import {SharedFileUploader} from '@common/ui/file-uploader';
import {cleanup, fireEvent, render} from '@testing-library/react';
import {afterEach, expect, test, vi} from 'vitest';
import type {ComponentProps} from 'react';

vi.mock('@common/uploads/uploader/create-file-upload', () => ({
  restrictionsFromConfig: () => null,
}));

afterEach(cleanup);

test.each(['digitalProductFiles', 'courseVideos', 'courseResources'] as const)(
  '%s passes workspace identity to the upload strategy',
  uploadType => {
    const uploadSingle = vi.fn().mockReturnValue('upload-1');
    const store = {getState: () => ({uploadSingle})} as unknown as ComponentProps<typeof FileUploadContext.Provider>['value'];
    const {container} = render(
      <FileUploadContext.Provider value={store}>
        <SharedFileUploader uploadType={uploadType} workspaceId={42} onUploaded={vi.fn()} />
      </FileUploadContext.Provider>,
    );
    const file = new File(['content'], 'test.txt', {type: 'text/plain'});
    fireEvent.change(container.querySelector('input[type=file]')!, {target: {files: [file]}});
    expect(uploadSingle).toHaveBeenCalledWith(file, expect.objectContaining({
      uploadType,
      metadata: {workspaceId: '42'},
    }));
  },
);

test('passes the visible extension policy to the shared upload validator', () => {
  const uploadSingle = vi.fn().mockReturnValue('upload-1');
  const store = {getState: () => ({uploadSingle})} as unknown as ComponentProps<typeof FileUploadContext.Provider>['value'];
  const {container} = render(
    <FileUploadContext.Provider value={store}>
      <SharedFileUploader
        uploadType="digitalProductFiles"
        accept=".pdf,.epub,.zip,.txt"
        onUploaded={vi.fn()}
      />
    </FileUploadContext.Provider>,
  );
  const file = new File(['valid epub'], 'chapter.epub', {
    type: 'application/octet-stream',
  });

  fireEvent.change(container.querySelector('input[type=file]')!, {
    target: {files: [file]},
  });

  expect(uploadSingle).toHaveBeenCalledWith(
    file,
    expect.objectContaining({
      uploadType: 'digitalProductFiles',
      restrictions: expect.objectContaining({
        allowedFileTypes: ['.pdf', '.epub', '.zip', '.txt'],
      }),
    }),
  );
});
