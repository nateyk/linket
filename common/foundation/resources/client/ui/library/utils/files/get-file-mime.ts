import {extensionFromFilename} from './extension-from-filename';

const extensionsToMime: Record<string, string> = {
  md: 'text/markdown',
  markdown: 'text/markdown',
  pdf: 'application/pdf',
  epub: 'application/epub+zip',
  zip: 'application/zip',
  txt: 'text/plain',
  mp4: 'video/mp4',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  svg: 'image/svg+xml',
  jpg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  yaml: 'text/yaml',
  yml: 'text/yaml',
  log: 'text/plain',
};

const mimeAliasesToCanonical: Record<string, string> = {
  'application/x-epub+zip': 'application/epub+zip',
  'application/x-zip': 'application/zip',
  'application/x-zip-compressed': 'application/zip',
  'application/zip-compressed': 'application/zip',
  'audio/mp3': 'audio/mpeg',
  'audio/x-mp3': 'audio/mpeg',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/vnd.wave': 'audio/wav',
  'audio/x-pn-wav': 'audio/wav',
};

export function getFileMime(file: File): string {
  const fileExtension = file.name
    ? extensionFromFilename(file.name).toLowerCase()
    : null;
  const reportedMime = file.type
    ?.split(';', 1)[0]
    ?.trim()
    .toLowerCase();

  // Browser and platform MIME databases use several labels for the same
  // formats. Normalize supported aliases before upload-policy validation.
  // Some platforms report a generic binary MIME for known file extensions.
  // Use the extension mapping in that case; server-side validation still uses
  // the detected content MIME before accepting the upload.
  const isGenericMime =
    reportedMime === 'application/octet-stream' ||
    reportedMime === 'binary/octet-stream';
  if (reportedMime && !isGenericMime) {
    return mimeAliasesToCanonical[reportedMime] ?? reportedMime;
  }

  if (fileExtension && fileExtension in extensionsToMime) {
    return extensionsToMime[fileExtension];
  }

  return reportedMime || 'application/octet-stream';
}
