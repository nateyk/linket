'use client';

import {FileEntry} from '@app/gen/schemas/file-entry';
import {UploadType} from '@app/site-config';
import {restrictionsFromConfig} from '@common/uploads/uploader/create-file-upload';
import {useActiveUpload} from '@common/uploads/uploader/use-active-upload';
import {
  uploadMaxFileSize,
  validateEncodedImage,
} from '@common/uploads/utils/encode-cropped-image';
import {Button} from '@shadcn/button/button';
import {Dialog} from '@shadcn/dialog/dialog';
import {Dropdown} from '@shadcn/dropdown/dropdown';
import {cropDialogWidthClass} from '@shadcn/image-crop/crop-dialog-width';
import {loadCropEditor, type CropEditorModule} from './crop-editor-loader';
import {Trans} from '@ui/i18n/trans';
import {toast} from '@ui/toast/toast';
import {cn} from '@ui/utils/cn';
import {prettyBytes} from '@ui/utils/files/pretty-bytes';
import {UploadedFile} from '@ui/utils/files/uploaded-file';
import {FileInputType} from '@ui/utils/files/file-input-config';
import {
  CameraIcon,
  MoreVerticalIcon,
  RotateCcwIcon,
  Trash2Icon,
  UploadIcon,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';

interface CroppedImageSelectorProps {
  value: string | null | undefined;
  onChange: (url: string, entry?: FileEntry) => void;
  uploadType: keyof typeof UploadType;
  aspect?: number;
  className?: string;
  previewClassName?: string;
  placeholderVariant?: 'dropzone' | 'icon' | 'text';
  fit?: 'cover' | 'contain';
  shape?: 'circle' | 'square' | 'cover';
  placeholderIcon?: React.ReactNode;
  /** Show the helper text under the control. */
  showHint?: boolean;
  /**
   * Raw CSS length for the crop frame corners, so the dialog previews the
   * radius the image will actually render with instead of a sharp rectangle.
   */
  cropRadius?: string;
  /**
   * Accessible name for the sr-only file input and the image's replace/remove
   * menu trigger (A-03/A-04). Pass the same text as the visible field label
   * (e.g. "Cover image") so the control, its label and its menu read as one
   * thing. Translated by the caller — this component never builds strings.
   * When set, the crop dialog title reuses this name.
   */
  label?: string;
  descriptionId?: string;
}

function useCroppedUpload({
  onChange,
  uploadType,
  onUploadError,
}: Pick<CroppedImageSelectorProps, 'onChange' | 'uploadType'> & {
  onUploadError?: () => void;
}) {
  const {uploadFile, uploadStatus, percentage} = useActiveUpload();
  const isUploading = uploadStatus === 'inProgress';

  const uploadCroppedFile = useCallback(
    (file: File): boolean => {
      const restrictions = restrictionsFromConfig({uploadType});
      const error = validateEncodedImage(new UploadedFile(file), restrictions);
      if (error) {
        toast.danger(error);
        return false;
      }

      uploadFile(file, {
        uploadType,
        showToastOnRestrictionFail: true,
        showToastOnBackendError: true,
        restrictions,
        onSuccess: entry => onChange(entry.url, entry),
        onError: m => {
          onUploadError?.();
          if (m) toast.danger(m);
        },
      });
      return true;
    },
    [onChange, onUploadError, uploadFile, uploadType],
  );

  return {uploadCroppedFile, isUploading, percentage};
}

export function CroppedImageSelector({
  value,
  onChange,
  uploadType,
  aspect = 1,
  className,
  previewClassName,
  placeholderVariant = 'dropzone',
  fit = 'cover',
  shape = 'square',
  placeholderIcon,
  showHint = true,
  cropRadius,
  label,
  descriptionId,
}: CroppedImageSelectorProps) {
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [cropEditor, setCropEditor] = useState<CropEditorModule | null>(null);
  const [cropLoadFailed, setCropLoadFailed] = useState(false);

  // The crop engine is not needed until a file is selected. Keep the dialog
  // and the unsaved parent form usable even if its optional module fails.
  useEffect(() => {
    if (!pendingFile || cropEditor) return;
    let active = true;
    loadCropEditor().then(
      editor => { if (active) setCropEditor(editor); },
      () => { if (active) setCropLoadFailed(true); },
    );
    return () => { active = false; };
  }, [pendingFile, cropEditor]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Optimistic local preview: the cropped blob URL, shown the moment
  // Apply crop fires so the slot never sits empty (first cover) or stale
  // (re-crop) while the upload round-trips. Deliberately local to this
  // component — it must never go through onChange/setCover, or autosave
  // would persist a blob URL and wipe cover_file_entry_id to null.
  const [optimisticPreview, setOptimisticPreview] = useState<string | null>(
    null,
  );
  const optimisticPreviewRef = useRef<string | null>(null);
  useEffect(() => {
    optimisticPreviewRef.current = optimisticPreview;
  }, [optimisticPreview]);
  useEffect(
    () => () => {
      if (optimisticPreviewRef.current) {
        URL.revokeObjectURL(optimisticPreviewRef.current);
      }
    },
    [],
  );
  const clearOptimisticPreview = useCallback(() => {
    if (optimisticPreviewRef.current) {
      URL.revokeObjectURL(optimisticPreviewRef.current);
      optimisticPreviewRef.current = null;
    }
    setOptimisticPreview(null);
  }, []);
  const {uploadCroppedFile, isUploading, percentage} = useCroppedUpload({
    onChange,
    uploadType,
    onUploadError: clearOptimisticPreview,
  });

  // Once the server URL lands, the local blob preview has done its job.
  useEffect(() => {
    if (optimisticPreview && value && value !== optimisticPreview) {
      clearOptimisticPreview();
    }
  }, [value, optimisticPreview, clearOptimisticPreview]);

  const handleFileSelect = useCallback((file: File) => {
    setCropLoadFailed(false);
    setPendingFile(file);
    setCropOpen(true);
  }, []);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFileSelect(file);
      e.target.value = '';
    },
    [handleFileSelect],
  );

  const handleCrop = useCallback(
    (preview: string, croppedFile?: File) => {
      if (!croppedFile) return;
      // Only show the optimistic preview (and close the dialog) once the
      // upload actually starts — a validation failure keeps the dialog
      // open so the seller can retry.
      if (uploadCroppedFile(croppedFile)) {
        if (preview) setOptimisticPreview(preview);
        setCropOpen(false);
        setPendingFile(null);
      }
    },
    [uploadCroppedFile],
  );

  const openPicker = useCallback(() => inputRef.current?.click(), []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (!isUploading && file && file.type.startsWith('image/'))
        handleFileSelect(file);
    },
    [handleFileSelect, isUploading],
  );

  const isAvatar = shape === 'circle';
  const previewCls =
    shape === 'circle'
      ? 'rounded-full object-cover'
      : shape === 'cover'
        ? 'object-cover'
        : fit === 'cover'
          ? 'object-cover'
          : 'object-contain';

  const shellRadius =
    shape === 'circle'
      ? 'rounded-full'
      : shape === 'cover'
        ? 'rounded-input'
        : 'rounded-card';

  // Cover (and non-circle square) previews share the crop aspect so the
  // empty dropzone and filled tile match the dialog window.
  const aspectBoxStyle: CSSProperties | undefined =
    shape === 'cover' || shape === 'square'
      ? {aspectRatio: String(aspect)}
      : undefined;

  const effectiveCropRadius =
    cropRadius ?? (shape === 'circle' ? '9999px' : undefined);

  // The optimistic blob preview stands in for the server URL until the
  // upload response lands — the slot shows the new crop immediately.
  const displayValue = optimisticPreview ?? value;

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={FileInputType.image}
        hidden
        aria-label={label}
        aria-describedby={descriptionId}
        onChange={handleInputChange}
        disabled={isUploading}
      />

      {displayValue ? (
        <div
          className={cn(
            'group relative',
            shape === 'circle' ? 'aspect-square shrink-0' : 'overflow-hidden',
            shellRadius,
            className,
          )}
          style={aspectBoxStyle}
        >
          <img
            src={displayValue}
            alt=""
            className={cn('size-full', previewCls, previewClassName)}
          />
          <div
            className={cn(
              'absolute opacity-100',
              isAvatar ? '-end-2 -bottom-2' : 'end-2 top-2',
            )}
          >
            <Dropdown.Root>
              <Dropdown.Trigger
                render={
                  <Button
                    size="icon-xs"
                    variant={isAvatar ? 'ghost' : 'outline'}
                    aria-label={label}
                    aria-describedby={descriptionId}
                    className={isAvatar
                      ? 'size-11 rounded-full p-0 hover:bg-transparent data-pressed:bg-transparent'
                      : 'size-8 rounded-full bg-card shadow-sm hover:bg-card pointer-coarse:size-11'}
                  />
                }
              >
                {isAvatar ? (
                  // A compact visible badge with a full 44px touch target.
                  <span className="flex size-8 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm">
                    <CameraIcon className="size-4" aria-hidden="true" />
                  </span>
                ) : (
                  <MoreVerticalIcon className="size-3.5" aria-hidden="true" />
                )}
              </Dropdown.Trigger>
              <Dropdown.Content align="end">
                <Dropdown.Item disabled={isUploading} onClick={openPicker}>
                  <UploadIcon aria-hidden="true" />
                  <Trans message="Replace" />
                </Dropdown.Item>
                <Dropdown.Item
                  variant="destructive"
                  disabled={isUploading}
                  onClick={() => onChange('')}
                >
                  <Trash2Icon aria-hidden="true" />
                  <Trans message="Remove" />
                </Dropdown.Item>
              </Dropdown.Content>
            </Dropdown.Root>
          </div>
          {isUploading && (
            <div className="absolute inset-x-2 bottom-2 h-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-all"
                style={{width: `${Math.min(100, Math.round(percentage))}%`}}
              />
            </div>
          )}
        </div>
      ) : placeholderIcon ? (
        <button
          type="button"
          aria-label={label}
          aria-describedby={descriptionId}
          onClick={openPicker}
          disabled={isUploading}
          style={aspectBoxStyle}
          className={cn(
            'relative flex items-center justify-center overflow-hidden border border-dashed border-input transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50',
            shape === 'circle'
              ? 'aspect-square size-32 shrink-0 rounded-full'
              : 'w-full rounded-input p-3',
            className,
          )}
        >
          <div className="size-full">{placeholderIcon}</div>
        </button>
      ) : (
        <button
          type="button"
          aria-label={label}
          aria-describedby={descriptionId}
          onClick={openPicker}
          disabled={isUploading}
          onDragOver={e => e.preventDefault()}
          onDragEnter={e => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={e => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={handleDrop}
          style={aspectBoxStyle}
          className={cn(
            'relative flex min-w-0 flex-col items-center justify-center gap-1 border border-dashed border-input bg-muted/20 px-3 py-3 text-center transition-colors hover:bg-muted/40 disabled:opacity-50',
            shape === 'circle'
              ? 'aspect-square size-32 shrink-0 rounded-full'
              : 'w-full rounded-input',
            isDragging && 'border-primary bg-primary/5',
            className,
          )}
        >
          <div className="flex size-7 items-center justify-center rounded-full bg-muted">
            <UploadIcon className="size-3.5 text-muted-foreground" />
          </div>
          {isUploading ? (
            <>
              <span className="text-sm font-medium text-foreground">
                <Trans message="Uploading…" />
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {Math.min(100, Math.round(percentage))}%
              </span>
            </>
          ) : (
            <>
              <span className="text-sm font-medium text-foreground">
                <Trans message="Choose image" />
              </span>
              {placeholderVariant === 'dropzone' && (
                <>
                  <span className="hidden text-xs text-muted-foreground pointer-fine:block">
                    <Trans message="or drag and drop" />
                  </span>
                  <span className="text-xs text-muted-foreground">
                    <Trans message="You can crop the image before uploading." />
                  </span>
                </>
              )}
            </>
          )}
        </button>
      )}

      {showHint && (
        <p className="text-xs text-muted-foreground">
          <Trans
            message="JPG, PNG, or WebP up to :size. Large images are compressed to WebP automatically."
            values={{size: prettyBytes(uploadMaxFileSize(uploadType))}}
          />
        </p>
      )}

      <Dialog.Root
        open={cropOpen}
        onOpenChange={open => {
          setCropOpen(open);
          if (!open) {
            setPendingFile(null);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop />
          <Dialog.Content
            className={cn(
              'max-h-[calc(100dvh-1rem)] gap-2 overflow-y-auto p-3.5 sm:p-4',
              cropDialogWidthClass(aspect),
            )}
          >
            <Dialog.Header className="min-h-7 justify-center gap-0.5 pr-9">
              <Dialog.Title>
                {label ? label : <Trans message="Crop image" />}
              </Dialog.Title>
              <Dialog.Description className="text-sm leading-5 text-muted-foreground">
                <Trans message="Drag to reposition the image. Adjust Zoom, then apply the crop." />
              </Dialog.Description>
            </Dialog.Header>
            {pendingFile && cropEditor ? (
              <cropEditor.ImageCrop
                aspect={aspect}
                file={pendingFile}
                onCrop={handleCrop}
                radius={effectiveCropRadius}
              >
                {/* flex-none: Dialog.Body defaults to flex-1 and leaves a tall
                    empty band between Zoom and the footer. */}
                <Dialog.Body className="-mx-3.5 flex-none grow-0 px-3.5 py-0 sm:-mx-4 sm:px-4">
                  <cropEditor.ImageCropContent />
                </Dialog.Body>
                <Dialog.Footer className="-mx-3.5 -mb-3.5 flex-row flex-wrap items-center justify-end gap-1.5 border-t border-border/60 px-3.5 pt-2.5 pb-3.5 sm:-mx-4 sm:-mb-4 sm:px-4 sm:pt-2.5 sm:pb-4">
                  <cropEditor.ImageCropReset asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="mr-auto px-2"
                    >
                      <RotateCcwIcon data-icon="inline-start" />
                      <Trans message="Reset" />
                    </Button>
                  </cropEditor.ImageCropReset>
                  <Dialog.CloseButton variant="outline" size="sm">
                    <Trans message="Cancel" />
                  </Dialog.CloseButton>
                  <cropEditor.ImageCropApply asChild>
                    <Button type="button" size="sm">
                      <Trans message="Apply crop" />
                    </Button>
                  </cropEditor.ImageCropApply>
                </Dialog.Footer>
              </cropEditor.ImageCrop>
            ) : pendingFile ? (
              <>
                <Dialog.Body className="space-y-2">
                  {cropLoadFailed ? (
                    <p role="alert" className="text-sm text-destructive">
                      <Trans message="Could not load the image editor. Close this dialog and choose the image again." />
                    </p>
                  ) : (
                    <p role="status" className="text-sm text-muted-foreground">
                      <Trans message="Loading image editor…" />
                    </p>
                  )}
                </Dialog.Body>
                <Dialog.Footer className="flex-row justify-end">
                  <Dialog.CloseButton variant="outline" size="sm">
                    <Trans message="Cancel" />
                  </Dialog.CloseButton>
                </Dialog.Footer>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                <Trans message="No image selected." />
              </p>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

export function CroppedAvatar(
  props: Omit<CroppedImageSelectorProps, 'aspect' | 'shape'> & {
    aspect?: number;
  },
) {
  // When the caller passes storefront radius (previewClassName / cropRadius),
  // do not force a circle — public avatars follow container radius, not full.
  const storefrontShape = Boolean(props.previewClassName || props.cropRadius);

  return (
    <CroppedImageSelector
      {...props}
      aspect={props.aspect ?? 1}
      shape={storefrontShape ? 'square' : 'circle'}
    />
  );
}

export function CroppedCover(
  props: Omit<CroppedImageSelectorProps, 'aspect' | 'shape'> & {
    aspect?: number;
  },
) {
  return (
    <CroppedImageSelector
      {...props}
      aspect={props.aspect ?? 16 / 9}
      shape="cover"
      className={cn('w-full', props.className)}
    />
  );
}
