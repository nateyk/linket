import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';

describe('large text responsive header UX-34', () => {
  test('keeps a single mobile breadcrumb/action row while preserving accessible icon controls', () => {
    const source = fs.readFileSync(
      path.resolve('resources/client/dashboard/digital-products/digital-product-form-page.tsx'),
      'utf8',
    );
    expect(source).toContain('max-sm:h-14 max-sm:flex-nowrap max-sm:gap-1');
    expect(source).toContain('max-sm:w-0 max-sm:flex-1 max-sm:overflow-hidden');
    expect(source).toContain('<Breadcrumb.Page className="max-sm:block max-sm:min-w-0 max-sm:truncate">{pageTitle}</Breadcrumb.Page>');
    expect(source).toContain('max-sm:ms-0 max-sm:gap-1');
    expect(source).toContain('max-lg:hidden');
    expect(source).toContain('max-lg:size-11 max-lg:px-0');
    expect(source).toContain('aria-label={trans({message: \'Preview\'})}');
  });
});

describe('digital product form submission', () => {
  test('only enables submission for draft or rejected products', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );

    expect(source).toContain(
      "product.status === 'draft' || product.status === 'rejected'",
    );
  });

  test('uses the saved resource from the API data envelope when submitting', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );

    expect(source).toContain('saved = response.data.data as Product;');
    expect(source).toContain(
      'await apiClient.post(`/api/v1/items/${saved.id}/submit`);',
    );
  });

  test('course selectors bypass the generic product details form', () => {
    const selectionPage = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/product-type-selection-page.tsx',
      ),
      'utf8',
    );
    const dialog = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/create-product-dialog.tsx',
      ),
      'utf8',
    );
    const flow = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/product-create-flow.ts',
      ),
      'utf8',
    );

    expect(selectionPage).toContain('productTypeCreateUrl(selectedType)');
    expect(flow).toContain('productTypeCreateUrl');
    expect(dialog).toContain('ProductTypePicker');
    expect(dialog).toContain('productTypeCreateUrl(selectedType)');
    expect(dialog).not.toContain('useProductCreateWizard');
  });

  test('existing course edit links redirect to the course builder', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );

    expect(source).toContain("if (item.type === 'course')");
    expect(source).toMatch(
      /navigate\(\s*`\/dashboard\/items\/\$\{item\.id\}\/course\?notice=moved-to-builder`,\s*\{\s*replace: true,?\s*\}\s*,?\s*\);/,
    );
    expect(
      source.indexOf('/api/v1/items/${productId}'),
    ).toBeLessThan(source.indexOf('/api/v1/biolinks?fields_preset=minimal'));
  });

  test('loads product and Storefront data through the shared API client', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );

    expect(source).toMatch(
      /await apiClient\.get\(\s*`\/api\/v1\/items\/\$\{productId\}`\s*,?\s*\)/,
    );
    expect(source).toMatch(
      /await apiClient\.get\(\s*'\/api\/v1\/biolinks\?fields_preset=minimal'\s*,?\s*\)/,
    );
  });

  test('routes validation and upload errors to the relevant product sections', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );

    expect(source).toContain('const [fieldErrors, setFieldErrors]');
    expect(source).toContain('getValidationErrors(reason)');
    expect(source).toContain('errors.title');
    expect(source).toContain('errors.price_cents');
    expect(source).toContain('errors.cover_file_entry_id');
    expect(source).toContain('fieldErrors.file_ids');
    expect(source).toContain('<SharedFileUploader');
    expect(source).toContain('uploadType="digitalProductFiles"');
    expect(source).toContain('sampleSectionKind');
    expect(source).toContain('Files buyers get after purchase');
    expect(source).toContain('Preview tracks');
    expect(source).toContain('Sample PDF');
    const uploaderSource = fs.readFileSync(
      path.resolve('common/foundation/resources/client/ui/file-uploader.tsx'),
      'utf8',
    );
    expect(uploaderSource).toContain('showToastOnBackendError: true');
    expect(uploaderSource).toContain('showToastOnRestrictionFail: true');
  });

  test('warns that a published product update may require review after an edit', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );

    expect(source).toContain("product?.status === 'approved' && dirty");
    expect(source).toContain(
      'Changes to approved products may require review. The published version remains available during review.',
    );
  });
});

describe('safe save and submit recovery UX-22', () => {
  test('retains persisted product ID after a failed submit rather than posting another new item', () => {
    const source = fs.readFileSync(
      path.resolve('resources/client/dashboard/digital-products/digital-product-form-page.tsx'),
      'utf8',
    );
    expect(source).toContain('savedBeforeSubmitFailure');
    expect(source).toContain('productSubmissionRecovery: recovery');
    expect(source).toContain('productSubmissionErrors: validationErrors');
    expect(source).toContain('navigate(`/dashboard/items/${saved.id}/edit`');
    expect(source).toContain('saveInFlight.current');
  });

  test('unknown new-product creation or submission blocks a second mutation', () => {
    const source = fs.readFileSync(
      path.resolve('resources/client/dashboard/digital-products/digital-product-form-page.tsx'),
      'utf8',
    );
    expect(source).toContain('setCreationUncertain(true)');
    expect(source).toContain("submissionRecovery === 'uncertain'");
    expect(source).toContain('Check My Items');
    expect(source).toContain('role="alert"');
  });
});

describe('optional Storefront placement UX-21', () => {
  test('distinguishes selecting Storefronts from publishing or submission requirements', () => {
    const source = fs.readFileSync(
      path.resolve('resources/client/dashboard/digital-products/digital-product-form-page.tsx'),
      'utf8',
    );
    expect(source).toContain('You can sell this product directly. Create a Storefront later if you want to display it there.');
    expect(source).not.toContain('Optional. Choose where customers can find this product after approval.');
    expect(source).toContain('No Storefront selected');
    expect(source).toContain('[one :count Storefront selected|other :count Storefronts selected]');
    expect(source).toContain('Storefront placement takes effect after approval.');
    expect(source).not.toContain('This product is placed on storefronts, but it will not appear publicly until it is approved.');
  });

  test('keeps selection associated with existing Storefront checkboxes, not buyer links', () => {
    const source = fs.readFileSync(
      path.resolve('resources/client/dashboard/digital-products/digital-product-form-page.tsx'),
      'utf8',
    );
    expect(source).toContain('checked={selectedIds.includes(page.id)}');
    expect(source).toContain('selectedIds.filter(id => id !== page.id)');
    expect(source).toContain('selectedIds.includes(page.id) ? selectedIds : [...selectedIds, page.id]');
    expect(source).toContain('<Dropdown.CheckboxItem');
    expect(source).toContain('Choose Storefronts');
    expect(source).not.toContain('className="divide-y" role="group"');
  });
});

describe('digital product list submission', () => {
  test('loads the product list through the shared API client', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-products-page.tsx',
      ),
      'utf8',
    );

    // The product list now uses paginated, filterable requests.
    expect(source).toContain("await apiClient.get('/api/v1/items', {");
    expect(source).toContain('per_page: 12,');
    expect(source).toContain('page,');
  });

  test('does not require downloadable files before submitting a course', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-products-page.tsx',
      ),
      'utf8',
    );

    expect(source).toContain(
      'disabled={submitting || busy || (!isCourse && !product.files?.length)}',
    );
  });
});

describe('digital product file capability', () => {
  // Regression: the uploader advertised formats (AAC) that attach later
  // rejected, and the picker advertised Mobi which nothing accepted.
  // The accept list and help text must come from the server capability.
  const formSource = fs.readFileSync(
    path.resolve(
      'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
    ),
    'utf8',
  );
  const pickerSource = fs.readFileSync(
    path.resolve(
      'resources/client/dashboard/digital-products/product-type-picker.tsx',
    ),
    'utf8',
  );

  test('accept list comes from bootstrap, not a hardcoded string', () => {
    expect(formSource).toContain('product_file_formats');
    expect(formSource).not.toContain('accept=".pdf');
    expect(formSource).not.toContain('.aac');
  });

  test('help text comes from the server hint, not a hardcoded list', () => {
    expect(formSource).not.toContain('M4A, or AAC');
    expect(formSource).toContain('fileHint');
  });

  test('ebook picker copy no longer advertises Mobi', () => {
    expect(pickerSource).not.toContain('Mobi');
    expect(pickerSource).toContain('PDF and EPUB');
  });
});

describe('inline Free or Paid pricing', () => {
  test('creator selects free or paid within the editor, not an earlier wizard step', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );

    expect(source).toContain('<BillingModePicker');
    expect(source).toContain('effectiveBilling');
    expect(source).toContain('priceForBillingMode(price, mode)');
    expect(source).toContain("effectiveBilling === 'paid' && priceCents <= 0");
    expect(source).not.toContain("isApproved={product?.status === 'approved'}");
  });
});

describe('product builder preview', () => {
  // The Customer preview must render through the shared ProductCard so
  // creators see exactly what storefront customers see.
  const previewSource = fs.readFileSync(
    path.resolve(
      'resources/client/dashboard/digital-products/product-preview.tsx',
    ),
    'utf8',
  );

  test('preview reuses the shared ProductCard', () => {
    expect(previewSource).toContain(
      "import {ProductCard} from '@app/digital-products/shared/product-card'",
    );
    expect(previewSource).toContain('<ProductCard');
    expect(previewSource).toContain('meta={');
  });
});

describe('product form reassembly', () => {
  const source = fs.readFileSync(
    path.resolve(
      'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
    ),
    'utf8',
  );

  test('initializes the creation provider from wizard query params', () => {
    expect(source).toContain('parseWizardPrefill');
    expect(source).toContain('<ProductCreationProvider');
    expect(source).toContain('useProductCreation');
  });

  test('renders sections, progress, preview, and a single page title', () => {
    expect(source).toContain('<ProductFormSection');
    expect(source).toContain('<ProductFormProgress');
    expect(source).toContain('<ProductPreview');
    expect(source).toContain('<h1 className="sr-only">{pageTitle}</h1>');
    expect(source).toContain('<Breadcrumb.Root');
    expect(source).toContain('<Breadcrumb.Page className="max-sm:block max-sm:min-w-0 max-sm:truncate">{pageTitle}</Breadcrumb.Page>');
  });

  test('invalid fields carry accessible error state', () => {
    expect(source).toContain('<ProductFormField');
    expect(source).toContain('aria-invalid');
  });

  test('non-course authoring uses a wider shell without redundant status band', () => {
    // Ebook/digital/audio use the same wide shell without a second progress bar.
    // Course keeps its own max-w-6xl grid.
    expect(source).toContain("effectiveFileType !== 'course' ? 'mx-auto w-full max-w-5xl");
    expect(source).toContain("effectiveFileType !== 'course' ? 'mx-auto w-full max-w-5xl py-4 sm:py-5' : 'mx-auto w-full max-w-6xl py-4 sm:py-5'");
    expect(source).not.toContain("effectiveFileType !== 'course' ? 'mx-auto w-full max-w-3xl");
    expect(source).toContain('data-testid="product-authoring-layout"');
    expect(source).not.toContain('data-testid="product-setup-status"');
  });
});

describe('non-course editor visual consistency', () => {
  const source = fs.readFileSync(
    path.resolve('resources/client/dashboard/digital-products/digital-product-form-page.tsx'),
    'utf8',
  );

  test('shows one creator step at a time and preserves both optional samples and uploaded file controls', () => {
    expect(source).toContain('activeStep={activeNonCourseStep}');
    expect(source).toContain('onSelect={selectNonCourseStep}');
    expect(source).toContain('const previous = PRODUCT_AUTHORING_STEP_ORDER[index - 1]');
    expect(source).toContain('const next = PRODUCT_AUTHORING_STEP_ORDER[index + 1]');
    expect(source).toContain('<Trans message="Previous step" />');
    expect(source).toContain('<Trans message="Continue" />');
    expect(source).toContain('productAuthoringStepForErrors(validationErrors)');
    expect(source).not.toContain('sample: samples.length > 0');
  });

  test('non-course uses one step indicator without repeating progress status', () => {
    expect(source).toContain('data-testid="product-authoring-layout"');
    expect(source).toContain('<ProductAuthoringSteps');
    expect(source).toContain('xl:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]');
    expect(source).not.toContain('data-testid="product-setup-status"');
    expect(source).not.toContain('<Progress.Root');
    expect(source).toContain('<ProductFormProgress');
    expect(source).not.toContain('className="rounded-card-sm border border-border bg-muted/40 px-4 py-3 sm:px-5"');
  });

  test('caps only non-course cover dimensions while course cover stays unchanged', () => {
    expect(source).toContain("hidePricing ? 'aspect-video h-auto w-full max-w-lg' : 'aspect-video h-auto w-full'");
    expect(source).toContain('hidePricing={effectiveFileType !== \'course\'}');
    expect(source).toContain('aspect={16 / 9}');
  });

  test('uses a non-course-specific loading skeleton without replacing course loading', () => {
    expect(source).toContain('<NonCourseEditorSkeleton />');
    expect(source).toContain('data-testid="non-course-editor-skeleton"');
    expect(source).toContain('<DetailsSkeleton />');
    expect(source).toContain('<PreviewSkeleton />');
    expect(source).toContain('Loading product editor');
  });
});

describe('product form error focus and skeletons', () => {
  const source = fs.readFileSync(
    path.resolve(
      'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
    ),
    'utf8',
  );

  test('routes the first invalid field to a focusable id', async () => {
    const {firstInvalidFieldId} = await import('./product-create-flow');
    expect(firstInvalidFieldId({title: 'Required'})).toBe('product-title');
    expect(firstInvalidFieldId({price_cents: 'Invalid'})).toBe(
      'product-price',
    );
    expect(firstInvalidFieldId({file_ids: 'Required'})).toBe('product-files');
    expect(firstInvalidFieldId({})).toBeNull();
  });

  test('focuses the offending field and renders granular skeletons', () => {
    expect(source).toContain('firstInvalidFieldId');
    expect(source).toContain('getElementById');
    expect(source).toContain('.focus(');
    expect(source).toContain('DetailsSkeleton');
    expect(source).toContain('FilesSkeleton');
    expect(source).toContain('PreviewSkeleton');
    expect(source).toContain('id="product-files"');
  });
});

describe('keyboard shortcuts and preview', () => {
  test('handles Cmd+S to save draft', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );
    expect(source).toContain('keydown');
    expect(source).toContain('metaKey');
    expect(source).toContain('save');
  });
  test('preview shows character count and file sizes', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/product-preview.tsx',
      ),
      'utf8',
    );
    expect(source).toContain('character');
    expect(source).toContain('file');
  });
});

describe('product files dropzone', () => {
  test('renders the uploader bare, without an extra card wrapper', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );
    expect(source).toContain('uploadType="digitalProductFiles"');
    expect(source).toContain('bare');
  });
});

describe('product cover and attached files', () => {
  test('cover preview keeps a true 16:9 ratio like the storefront card', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );
    expect(source).toContain('aspect={16 / 9}');
    expect(source).toContain('aspect-video h-auto w-full');
  });
  test('attached files reuse the Attachment primitive with type icons', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );
    expect(source).toContain("from '@shadcn/attachment/attachment'");
    expect(source).toContain('<Attachment state="done"');
    expect(source).toContain('fileTypeIcon');
    expect(source).toContain('FileArchiveIcon');
  });
});

describe('course edit redirect', () => {
  test('routes course edits into the builder with an explanatory notice', () => {
    const source = fs.readFileSync(
      path.resolve(
        'resources/client/dashboard/digital-products/digital-product-form-page.tsx',
      ),
      'utf8',
    );

    expect(source).toContain('?notice=moved-to-builder');
  });
});

describe('shared Product and Service form field hierarchy', () => {
  const productField = fs.readFileSync(
    path.resolve('resources/client/dashboard/digital-products/product-form-field.tsx'),
    'utf8',
  );
  const serviceField = fs.readFileSync(
    path.resolve('resources/client/dashboard/services/service-form/service-form-field.tsx'),
    'utf8',
  );

  test('both field types use the same compact label and required-state typography', () => {
    for (const source of [productField, serviceField]) {
      expect(source).toContain('min-w-0');
      expect(source).toContain('text-sm font-medium leading-5');
      expect(source).toContain('className="text-destructive"');
      expect(source).toContain('<Field.Description');
      expect(source).toContain('<Field.Error');
    }
    expect(productField).toContain('className="min-w-0 gap-2"');
    expect(serviceField).not.toContain('(description || counter) && !error');
  });
});

describe('product editor compact breadcrumb header', () => {
  const source = fs.readFileSync(
    path.resolve('resources/client/dashboard/digital-products/digital-product-form-page.tsx'),
    'utf8',
  );

  test('uses one visible edit title and keeps the breadcrumb for creation', () => {
    const header = source.split('</DashboardLayout.SectionHeader>')[0];
    expect(header).toContain('<h1 className="sr-only">{pageTitle}</h1>');
    expect(header).toContain('<Breadcrumb.Link to="/dashboard/items">');
    expect(header).toContain('<Trans message="All products" />');
    expect(header).toContain('<Breadcrumb.Separator />');
    expect(header).toContain('<Breadcrumb.Page className="max-sm:block max-sm:min-w-0 max-sm:truncate">{pageTitle}</Breadcrumb.Page>');
    expect(header).not.toContain('ArrowLeftIcon');
    expect(header).toMatch(/productId \? \([\s\S]*<DashboardLayout\.SectionTitle\s+render={<h1 \/>}\s+className="max-sm:text-sm/);
    expect(header).not.toContain('<ProductStatus');
  });

  test('preserves a single canonical header divider, compact mobile layout and non-cluttered review feedback in the body', () => {
    expect(source).toContain('max-sm:h-14 max-sm:flex-nowrap max-sm:gap-1');
    expect(source).toContain('max-sm:w-0 max-sm:flex-1 max-sm:overflow-hidden');
    expect(source).toContain('product.has_pending_update === true');
    expect(source).toContain("aria-label={trans({message: 'Approved'})}");
    expect(source).not.toContain('<ProductStatus');
    expect(source).toContain('ms-auto flex');
  });
});

describe('type-specific details copy and layout consistency', () => {
  const source = fs.readFileSync(
    path.resolve('resources/client/dashboard/digital-products/digital-product-form-page.tsx'),
    'utf8',
  );

  test('tails title, cover, and descriptions per product type instead of generic guide copy', () => {
    expect(source).toContain('PRODUCT_DETAILS_COPY');
    expect(source).toContain("titleLabel: 'Book title'");
    expect(source).toContain("coverLabel: 'Book cover'");
    expect(source).toContain("titleLabel: 'Audio title'");
    expect(source).toContain("coverLabel: 'Cover artwork'");
    expect(source).toContain("titlePlaceholder: 'My digital guide'");
    expect(source).toContain('productType={effectiveFileType}');
  });

  test('uses flex gap-4 and subtle border dividers in authoring layout and skeleton', () => {
    expect(source).not.toContain('space-y-4');
    expect(source).toContain('flex min-w-0 flex-col gap-4');
    expect(source).toContain('border-t border-border/60 pt-4');
    expect(source).toContain('grid min-w-0 items-start gap-3 xl:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] xl:gap-6');
    expect(source).toContain('rounded-input border-input bg-background');
    expect(source).toContain('showHint={!hidePricing}');
  });
});
