import {CroppedCover} from '@common/uploads/components/cropped-image-selector';
import {uploadMaxFileSize} from '@common/uploads/utils/encode-cropped-image';
import {Trans} from '@ui/i18n/trans';
import {prettyBytes} from '@ui/utils/files/pretty-bytes';
import {useId, type ComponentProps} from 'react';

/** A single cover picker treatment for all creator setup forms. The vacant
 * state is compact; a selected image retains its actual 16:9 composition.
 * Crop, upload restrictions, progress, replacement and removal remain owned
 * by the existing CroppedCover component.
 */
export function CreationCoverInput({
  value,
  onChange,
  label,
}: Pick<ComponentProps<typeof CroppedCover>, 'value' | 'onChange' | 'label'>) {
  const descriptionId = useId();
  return (
    <>
      <CroppedCover
        value={value}
        onChange={onChange}
        uploadType="linkImages"
        aspect={16 / 9}
        label={label}
        descriptionId={descriptionId}
        showHint={false}
        placeholderVariant="text"
        className="w-full max-w-lg [&:is(button)]:h-28 sm:[&:is(button)]:h-32"
      />
      <p id={descriptionId} className="text-xs leading-5 text-muted-foreground">
        <Trans
          message="JPG, PNG, or WebP · 16:9 · :size max after crop"
          values={{size: prettyBytes(uploadMaxFileSize('linkImages'))}}
        />
      </p>
    </>
  );
}
