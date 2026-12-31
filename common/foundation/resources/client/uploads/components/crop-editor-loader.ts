// Keep the upload trigger independent of the optional crop engine.
export type CropEditorModule = typeof import('@shadcn/image-crop/image-crop');
export function loadCropEditor(): Promise<CropEditorModule> {
  return import('@shadcn/image-crop/image-crop');
}
