import {expect, test} from 'vitest';
import {getFileMime} from './get-file-mime';

test.each([
  ['zip', 'application/zip'],
  ['ZIP', 'application/zip'],
  ['pdf', 'application/pdf'],
  ['epub', 'application/epub+zip'],
  ['m4a', 'audio/mp4'],
  ['wav', 'audio/wav'],
])('uses the known .%s extension when the browser MIME is generic', (extension, mime) => {
  const file = {
    name: `sample.${extension}`,
    type: 'application/octet-stream',
  } as File;

  expect(getFileMime(file)).toBe(mime);
});

test('keeps generic MIME for an unknown extension', () => {
  const file = {name: 'sample.unknown', type: 'application/octet-stream'} as File;

  expect(getFileMime(file)).toBe('application/octet-stream');
});

test('preserves a specific reported MIME instead of trusting the extension', () => {
  const file = {name: 'sample.zip', type: 'text/plain'} as File;

  expect(getFileMime(file)).toBe('text/plain');
});
