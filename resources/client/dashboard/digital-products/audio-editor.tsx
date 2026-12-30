import {Trans} from '@ui/i18n/trans';
import {
  FileAudioIcon,
  HeadphonesIcon,
  PlayCircleIcon,
  StoreIcon,
  TagIcon,
} from 'lucide-react';
import type {ReactNode} from 'react';
import {
  ProductEditorSection,
  ProductEditorTwoColumnLayout,
} from './product-editor-section';

/** Audio editor: layout only; parent retains saves, uploads and server validation. */
export interface AudioEditorProps {
  details: ReactNode;
  files: ReactNode;
  sample: ReactNode;
  pricing: ReactNode;
  storefront: ReactNode;
}

export function AudioEditor({
  details,
  files,
  sample,
  pricing,
  storefront,
}: AudioEditorProps) {
  return (
    <ProductEditorTwoColumnLayout
      testId="audio-editor"
      primary={
        <>
          <ProductEditorSection
            id="audio-information"
            icon={HeadphonesIcon}
            title={<Trans message="Audio information" />}
          >
            {details}
          </ProductEditorSection>

          <ProductEditorSection
            id="audio-private-files"
            icon={FileAudioIcon}
            title={<Trans message="Full audio files" />}
            required
          >
            {files}
          </ProductEditorSection>

          <ProductEditorSection
            id="audio-public-clips"
            icon={PlayCircleIcon}
            title={<Trans message="Preview clips" />}
            optional
          >
            {sample}
          </ProductEditorSection>
        </>
      }
      secondary={
        <>
          <ProductEditorSection
            id="audio-pricing"
            icon={TagIcon}
            title={<Trans message="Price" />}
          >
            {pricing}
          </ProductEditorSection>

          <ProductEditorSection
            id="audio-storefront"
            icon={StoreIcon}
            title={<Trans message="Storefront placement" />}
            optional
          >
            {storefront}
          </ProductEditorSection>
        </>
      }
    />
  );
}
