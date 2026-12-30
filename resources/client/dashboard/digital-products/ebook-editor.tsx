import {Trans} from '@ui/i18n/trans';
import {
  BookOpenIcon,
  EyeIcon,
  FileIcon,
  StoreIcon,
  TagIcon,
} from 'lucide-react';
import type {ReactNode} from 'react';
import {
  ProductEditorSection,
  ProductEditorTwoColumnLayout,
} from './product-editor-section';

/** Ebook editor: layout only; parent retains saves, uploads and server validation. */
export interface EbookEditorProps {
  details: ReactNode;
  files: ReactNode;
  sample: ReactNode;
  pricing: ReactNode;
  storefront: ReactNode;
}

export function EbookEditor({
  details,
  files,
  sample,
  pricing,
  storefront,
}: EbookEditorProps) {
  return (
    <ProductEditorTwoColumnLayout
      testId="ebook-editor"
      primary={
        <>
          <ProductEditorSection
            id="ebook-information"
            icon={BookOpenIcon}
            title={<Trans message="Book information" />}
          >
            {details}
          </ProductEditorSection>

          <ProductEditorSection
            id="ebook-private-files"
            icon={FileIcon}
            title={<Trans message="Book files" />}
            required
          >
            {files}
          </ProductEditorSection>

          <ProductEditorSection
            id="ebook-public-sample"
            icon={EyeIcon}
            title={<Trans message="Sample pages" />}
            optional
          >
            {sample}
          </ProductEditorSection>
        </>
      }
      secondary={
        <>
          <ProductEditorSection
            id="ebook-pricing"
            icon={TagIcon}
            title={<Trans message="Price" />}
          >
            {pricing}
          </ProductEditorSection>

          <ProductEditorSection
            id="ebook-storefront"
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
