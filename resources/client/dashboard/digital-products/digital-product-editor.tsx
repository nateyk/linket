import {Trans} from '@ui/i18n/trans';
import {
  EyeIcon,
  FileIcon,
  FileTextIcon,
  StoreIcon,
  TagIcon,
} from 'lucide-react';
import type {ReactNode} from 'react';
import {
  ProductEditorSection,
  ProductEditorTwoColumnLayout,
} from './product-editor-section';

/**
 * Dedicated Digital Product editor layout. The parent owns API mutations,
 * authorization, uploads and saved-state transitions; this component owns
 * only the creator-facing information hierarchy.
 */
export interface DigitalProductEditorProps {
  details: ReactNode;
  files: ReactNode;
  sample: ReactNode;
  pricing: ReactNode;
  storefront: ReactNode;
}

export function DigitalProductEditor({
  details,
  files,
  sample,
  pricing,
  storefront,
}: DigitalProductEditorProps) {
  return (
    <ProductEditorTwoColumnLayout
      testId="digital-product-editor"
      primary={
        <>
          <ProductEditorSection
            id="digital-product-details"
            icon={FileTextIcon}
            title={<Trans message="Product details" />}
          >
            {details}
          </ProductEditorSection>

          <ProductEditorSection
            id="digital-product-files"
            icon={FileIcon}
            title={<Trans message="Files buyers receive" />}
            required
          >
            {files}
          </ProductEditorSection>

          <ProductEditorSection
            id="digital-product-sample"
            icon={EyeIcon}
            title={<Trans message="Sample PDF" />}
            optional
          >
            {sample}
          </ProductEditorSection>
        </>
      }
      secondary={
        <>
          <ProductEditorSection
            id="digital-product-pricing"
            icon={TagIcon}
            title={<Trans message="Price" />}
          >
            {pricing}
          </ProductEditorSection>

          <ProductEditorSection
            id="digital-product-storefront"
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
