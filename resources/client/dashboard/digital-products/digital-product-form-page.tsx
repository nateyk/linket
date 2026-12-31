import type {CopyDraftIdentity} from './product-ai-copy-review-state';
import {articleEditorTipTapExtensions} from '@common/article-editor/article-editor-tiptap-extensions';
import {useLogout} from '@common/auth/requests/use-logout';
import {useWorkspaceStore} from '@common/workspace/workspace-store';
import {apiClient} from '@common/http/query-client';
import {productSaveErrorMessage} from './product-save-error';
import {ClearFormatButton} from '@common/text-editor/menubar/clear-format-button';
import {Divider} from '@common/text-editor/menubar/divider';
import {FontStyleButtons} from '@common/text-editor/menubar/font-style-buttons';
import {FormatDropdown} from '@common/text-editor/menubar/format-dropdown';
import {LinkButton} from '@common/text-editor/menubar/link-button';
import {ListButtons} from '@common/text-editor/menubar/list-buttons';
import {TiptapEditorContent} from '@common/text-editor/tiptap-editor-content';
import {TipTapEditorProvider} from '@common/text-editor/tiptap-editor-provider';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {CreationCoverInput} from './creation-cover-input';
import {FileUploadProvider, useFileUploadStore} from '@common/uploads/uploader/file-upload-provider';
import {SharedFileUploader} from '@common/ui/file-uploader';
import {Accordion} from '@shadcn/accordion/accordion';
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from '@shadcn/attachment/attachment';
import {Alert} from '@shadcn/alert/alert';
import {AlertDialog} from '@shadcn/alert-dialog/alert-dialog';
import {Badge} from '@shadcn/badge/badge';
import {Breadcrumb} from '@shadcn/breadcrumb/breadcrumb';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Dialog} from '@shadcn/dialog/dialog';
import {Dropdown} from '@shadcn/dropdown/dropdown';
import {Checkbox} from '@shadcn/forms/checkbox/checkbox';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@shadcn/forms/input-group/input-group';
import {Input} from '@shadcn/forms/input/input';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {toast} from '@ui/toast/toast';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {FormattedBytes} from '@ui/i18n/formatted-bytes';
import {
  CheckIcon,
  ChevronDownIcon,
  Clock3Icon,
  FileArchiveIcon,
  FileIcon,
  FileTextIcon,
  EyeIcon,
  GraduationCapIcon,
  HeadphonesIcon,
  Link2Icon,
  MoreHorizontalIcon,
  SaveIcon,
  SearchIcon,
  SendIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {Link, useLocation, useNavigate, useParams, useSearchParams} from 'react-router';
import {isUncertainMutationOutcome} from './request-outcome';
import {parseWizardPrefill, firstInvalidFieldId, parseEtbToCents, priceForBillingMode, resolveCreateType, type BillingMode} from './product-create-flow';
import {formatEtbAmount, getProductPricePolicy, paidPriceError} from './product-price-policy';
import {DigitalProductEditor} from './digital-product-editor';
import {EbookEditor} from './ebook-editor';
import {AudioEditor} from './audio-editor';
import {ProductPreviewDialog} from './product-preview-dialog';
import {StorefrontProductPreview, previewPriceCents} from '../preview/storefront-preview';
import {BillingModePicker} from './billing-mode-picker';
import {
  ProductCreationProvider,
  sampleRequestPayload,
  useProductCreation,
} from './product-creation-context';
import type {FileEntry} from './product-creation-context';
import {
  ProductSampleFields,
  sampleSectionKind,
} from './product-sample-fields';
import {ProductSearchSettings} from './product-search-settings';
import {productSearchPayload} from './product-search-text';
import {ProductFormField} from './product-form-field';
import {ProductFormProgress} from './product-form-progress';
import {
  ProductFormSection,
  type ProductSetupSection,
} from './product-form-section';
import {ProductPreview} from './product-preview';
import {resolveProductReviewState} from './product-authoring-status';
import {ProductAiCopyReview} from './product-ai-copy-review';
import type {ProductType} from './product-type-picker';

type Biolink = {id: number; name: string; short_url?: string};

type Product = {
  id: number;
  title: string;
  description?: string | null;
  seo_noindex?: boolean;
  seo_title?: string | null;
  seo_description?: string | null;
  price_cents: number;
  currency: string;
  cover?: {id: number; url: string} | null;
  cover_file_entry_id?: number | null;
  files?: FileEntry[];
  samples?: Array<{
    id: number;
    file_entry_id: number;
    title?: string | null;
    kind: 'audio' | 'pdf';
    position: number;
    duration_ms?: number | null;
    name?: string | null;
    file_size?: number | null;
    extension?: string | null;
  }>;
  biolink_ids?: number[];
  status: string;
  has_pending_update?: boolean;
  review_requested_at?: string | null;
  type?: string;
};

type FieldErrors = Record<string, string>;
type SubmissionRecovery = 'failed' | 'uncertain';

// Each message is a static literal so the translation extractor finds it.
const PRODUCT_PAGE_TITLES = {
  create: {
    digital: <Trans message="Create digital product" />,
    ebook: <Trans message="Create e-book" />,
    audio: <Trans message="Create audio" />,
    course: <Trans message="Create course" />,
  },
  edit: {
    digital: <Trans message="Edit digital product" />,
    ebook: <Trans message="Edit e-book" />,
    audio: <Trans message="Edit audio" />,
    course: <Trans message="Edit course" />,
  },
};

const SECTION_META: Record<
  ProductSetupSection,
  {label: string; icon: typeof FileTextIcon; description: string}
> = {
  details: {
    label: 'Product details',
    icon: FileTextIcon,
    description:
      'Add the basic information customers will see before purchasing.',
  },
  files: {
    label: 'Product files',
    icon: FileIcon,
    description: 'Upload the files customers will receive after purchase.',
  },
  'bio-pages': {
    label: 'Storefront placement',
    icon: Link2Icon,
    description: 'Optional. Show this product on one or more Storefronts.',
  },
};

function hasSeoErrors(errors: Record<string, string> | undefined): boolean {
  return Boolean(errors?.seo_title || errors?.seo_description || errors?.seo_noindex);
}

export function Component() {
  const [searchParams] = useSearchParams();
  const {productId, creationType} = useParams();
  const prefill = parseWizardPrefill(searchParams);
  if (creationType) prefill.type = resolveCreateType(creationType);
  if (prefill.billing === 'free') prefill.price = '0';
  return (
    <FileUploadProvider>
      <ProductCreationProvider
        key={productId ?? `new:${creationType ?? 'legacy'}`}
        prefill={prefill}
        productId={productId ? Number(productId) : null}
      >
        <DigitalProductForm />
      </ProductCreationProvider>
    </FileUploadProvider>
  );
}

function DigitalProductForm() {
  const {productId} = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const routeRecovery = location.state as {
    productSubmissionRecovery?: SubmissionRecovery;
    productSubmissionErrors?: FieldErrors;
  } | null;
  const {trans} = useTrans();
  // P1-A identity: read the signed-in user from bootstrap data directly.
  // useAuth() throws when bootstrap data is absent (its getter dereferences
  // it), and this page must still render its error states then.
  const user = getBootstrapData()?.user ?? null;
  const logout = useLogout();
  const activeWorkspace = useWorkspaceStore(s => s.activeWorkspace);
  const {state, actions, dirty, autoSaveState, autoSavePending, aiCopyApproval, aiCopySaveConflict, billing} = useProductCreation();
  const title = state.title;
  const description = state.description;
  const price = state.price;
  const coverUrl = state.coverUrl;
  const coverFileId = state.coverFileId;
  const files = state.files;
  const samples = state.samples;
  const biolinkIds = state.biolinkIds;
  const productType = state.productType as ProductType | null;
  const [product, setProduct] = useState<Product | null>(null);
  const [billingChoice, setBillingChoice] = useState<BillingMode | null>(billing);
  const effectiveBilling: BillingMode | null =
    billingChoice ?? (product ? (product.price_cents === 0 ? 'free' : 'paid') : null);
  const [biolinks, setBiolinks] = useState<Biolink[]>([]);
  const [storefrontLoadStatus, setStorefrontLoadStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [storefrontRetry, setStorefrontRetry] = useState(0);
  const [loading, setLoading] = useState(!!productId);
  const [productLoadRetry, setProductLoadRetry] = useState(0);
  // P1-A: a 403 load (another account/workspace) is not a generic load
  // failure — it gets a human message with actions, never the raw axios
  // string. Kept separate from `error` so the two renders can't mix.
  const [productLoadForbidden, setProductLoadForbidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const hasPendingUploads = useFileUploadStore(state => state.activeUploadsCount > 0);
  const [submitting, setSubmitting] = useState(false);
  // A confirmed save followed by failed submission must not create again.
  const saveInFlight = useRef(false);
  const mutationUncertain = useRef(false);
  const [creationUncertain, setCreationUncertain] = useState(false);
  const [submissionRecovery, setSubmissionRecovery] = useState<SubmissionRecovery | null>(
    routeRecovery?.productSubmissionRecovery === 'uncertain'
      ? 'uncertain'
      : routeRecovery?.productSubmissionRecovery === 'failed' ? 'failed' : null,
  );
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>(
    routeRecovery?.productSubmissionErrors ?? {},
  );
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(() =>
    firstInvalidFieldId(routeRecovery?.productSubmissionErrors ?? {}),
  );
  const [convertToEtb, setConvertToEtb] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [seoOpen, setSeoOpen] = useState(() =>
    pendingFocusId
      ? pendingFocusId.startsWith('product-search-')
      : hasSeoErrors(routeRecovery?.productSubmissionErrors),
  );
  const [openSection, setOpenSection] = useState<ProductSetupSection | null>(
    'details',
  );

  // Auto-save only runs for drafts: the approved→draft revert is promised to
  // the user as an explicit Save action (the warning banner below), so
  // auto-save must not perform it (Review Focus #1). `product` is null while
  // the GET is in flight, which also keeps auto-save off during load.
  useEffect(() => {
    // Every draft edit resets the idle debounce, including edits made after
    // a failed autosave while "dirty" is already true.
    if (dirty && product?.status === 'draft') actions.autoSave();
  }, [dirty, state, actions.autoSave, product?.status]);

  useEffect(() => {
    if (loading || saving || !pendingFocusId) return;

    // Consume validation focus only after React has committed the visible
    // editor, including removal of its native inert attribute after saving.
    // Base UI fields and newly opened sections can register their controls
    // a frame later, so retry briefly if the first focus attempt misses.
    const focusId = pendingFocusId;
    const deadline = performance.now() + 500;
    let frame: number;
    const focusField = () => {
      const field = document.getElementById(focusId);
      if (field && !field.closest('[inert]')) {
        field.focus({preventScroll: false});
        if (document.activeElement === field) {
          setPendingFocusId(null);
          return;
        }
      }
      if (performance.now() < deadline) {
        frame = requestAnimationFrame(focusField);
      } else {
        setPendingFocusId(null);
      }
    };
    frame = requestAnimationFrame(focusField);
    return () => cancelAnimationFrame(frame);
  }, [loading, saving, pendingFocusId, openSection, seoOpen]);

  const validateField = useCallback(
    (field: string, value: string) => {
      if (field === 'title' && !value.trim()) {
        setFieldErrors(current => ({...current, title: 'Title is required'}));
      } else if (field === 'title') {
        setFieldErrors(current => {
          const next = {...current};
          delete next.title;
          return next;
        });
      }
      if (field === 'price') {
        // The price input only renders for paid billing, so validate
        // against the real server policy, not a hardcoded ETB 0: a paid
        // price below the minimum is invalid here, not only at save.
        const cents = Math.round(Number(value) * 100);
        const policyError = paidPriceError(cents, getProductPricePolicy());
        if (policyError !== null) {
          setFieldErrors(current => ({...current, price_cents: policyError}));
        } else {
          setFieldErrors(current => {
            const next = {...current};
            delete next.price_cents;
            return next;
          });
        }
      }
      if (field === 'description' && value.length > 5000) {
        setFieldErrors(current => ({...current, description: 'Description too long'}));
      } else if (field === 'description') {
        setFieldErrors(current => {
          const next = {...current};
          delete next.description;
          return next;
        });
      }
    },
    [],
  );

  // Creator-facing file formats come from the server capability
  // (App\Storefront\ProductFileFormats via bootstrap data) — never hardcoded.
  const effectiveFileType = (product?.type ?? productType ?? 'digital') as
    | 'digital'
    | 'ebook'
    | 'audio'
    | 'course';

  const fileCapability =
    getBootstrapData()?.product_file_formats?.[effectiveFileType];
  // Fallback for stale bootstrap payloads: the server-provided upload MIME
  // list for the same upload type. Also server data, never hardcoded.
  const fileAccept =
    fileCapability?.accept ??
    getBootstrapData()?.uploading_types?.digitalProductFiles?.accept?.join(
      ',',
    );
  const fileHint = fileCapability?.hint;
  // P1-A: derive edit vs create from the route, not from the loaded
  // product — a failed edit load must never read as a create page. The
  // type is unknowable until the GET succeeds, so a failed edit falls back
  // to "Edit digital product", which is strictly better than "Create".
  const pageTitle = productId
    ? PRODUCT_PAGE_TITLES.edit[effectiveFileType]
    : product
      ? PRODUCT_PAGE_TITLES.edit[effectiveFileType]
      : productType
        ? PRODUCT_PAGE_TITLES.create[productType]
        : <Trans message="Create digital product" />;

  // The product must be loaded exactly once per productId. `actions` is
  // rebuilt by the creation-context memo on every state change, so listing it
  // as a dependency re-fetched the product on every render and re-hydrated the
  // form, wiping typed input within one round trip (the unbounded
  // hydrate/refetch loop). Read the latest actions through a ref instead, so
  // the effect only tracks the route values that actually identify the load.
  const actionsRef = useRef(actions);
  useEffect(() => {
    actionsRef.current = actions;
  });

  useEffect(() => {
    // P2 (T2 review): this effect re-runs when the route's productId changes
    // (/items/1/edit → /items/2/edit). Without cancellation, product 1's
    // response can resolve AFTER product 2's and overwrite the form (and the
    // `product` record Save PUTs against). Only the latest request's response
    // may apply; the cleanup cancels the previous run.
    let cancelled = false;
    if (productId) {
      setLoading(true);
      setError(undefined);
      setProductLoadForbidden(false);
    }
    void (async () => {
      try {
        if (productId) {
          const response = await apiClient.get(
            `/api/v1/items/${productId}`,
          );
          if (cancelled) return;
          const item = response.data.data as Product;
          if (item.type === 'course') {
            navigate(
              `/dashboard/items/${item.id}/course?notice=moved-to-builder`,
              {
                replace: true,
              },
            );
            return;
          }
          setProduct(item);
          const coverId = item.cover_file_entry_id ?? item.cover?.id ?? null;
          actionsRef.current.hydrate({
            title: item.title,
            description: item.description ?? '',
            seoNoindex: item.seo_noindex ?? false,
            seoTitle: item.seo_title ?? '',
            seoDescription: item.seo_description ?? '',
            price: (item.price_cents / 100).toFixed(2),
            coverUrl: item.cover?.url ?? '',
            coverFileId: coverId,
            files: item.files ?? [],
            samples: (item.samples ?? []).map(sample => ({
              fileEntryId: sample.file_entry_id,
              name: sample.name ?? sample.title ?? 'Preview',
              fileSize: sample.file_size ?? undefined,
              extension: sample.extension ?? undefined,
              title: sample.title ?? '',
              durationMs: sample.duration_ms ?? null,
            })),
            biolinkIds: item.biolink_ids ?? [],
            productType: (item.type ?? 'digital') as ProductType,
          });
        }

      } catch (reason) {
        if (cancelled) return;
        // P1-A: a 403 means this product belongs to another account or
        // workspace (assertOwner). The axios message ("Request failed with
        // status code 403") explains nothing and Retry alone can never fix
        // it, so branch here and render the human message instead.
        if (
          (reason as {response?: {status?: number}})?.response?.status === 403
        ) {
          setProductLoadForbidden(true);
          return;
        }
        setError(
          reason instanceof Error
            ? reason.message
            : 'Unable to load this digital product.',
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate, productId, productLoadRetry]);

  // Optional Storefront lookup is independent of item hydration. A failed
  // request must not look like an empty account, wipe selected IDs, or block
  // product creation. Each retry invalidates only the previous list request.
  useEffect(() => {
    let cancelled = false;
    setStorefrontLoadStatus('loading');
    void (async () => {
      try {
        const response = await apiClient.get('/api/v1/biolinks?fields_preset=editor-picker');
        const records: unknown = response.data?.data;
        if (!Array.isArray(records)) throw new Error('Invalid Storefront list response');
        if (cancelled) return;
        setBiolinks(records as Biolink[]);
        setStorefrontLoadStatus('ready');
      } catch {
        if (!cancelled) setStorefrontLoadStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, [storefrontRetry]);

  const save = useCallback(
    async (submitAfterSave = false) => {
      if (saveInFlight.current || mutationUncertain.current || creationUncertain || hasPendingUploads || submissionRecovery === 'uncertain') return;
      if (productId && (!product || String(product.id) !== productId)) return;
      if (aiCopySaveConflict) {
        setError('This product changed since the AI copy was approved. Your edits remain here. Copy them before refreshing and generate a new suggestion.');
        return;
      }
      const priceCents = effectiveBilling === 'free' ? 0 : Math.round(Number(price) * 100);
      const effectiveType = product?.type ?? productType ?? 'digital';
      const isCourse = effectiveType === 'course';
      // The real price policy comes from the server (bootstrap data) —
      // never a hardcoded ETB 0. A null minimum means "no minimum".
      const pricePolicy = getProductPricePolicy();
      const missingTitle = !title.trim();
      const missingBilling = !effectiveBilling;
      const freeNotAllowed =
        effectiveBilling === 'free' && !pricePolicy.freeProductsAllowed;
      const priceError =
        freeNotAllowed
          ? 'Free products are not allowed on this platform.'
          : effectiveBilling === 'paid'
            ? paidPriceError(priceCents, pricePolicy)
            : null;
      const missingFile = !isCourse && !files.length;

      if (missingTitle || missingBilling || priceError !== null || missingFile) {
        // Inline errors on the failing sections, so the seller sees the
        // problem where they have to fix it — not only in the top alert.
        setFieldErrors(current => {
          const next = {...current};
          if (missingTitle) next.title = 'Title is required';
          else delete next.title;
          if (priceError !== null) next.price_cents = priceError;
          else delete next.price_cents;
          if (missingFile) {
            next.file_ids = 'Add one downloadable file before saving.';
          } else delete next.file_ids;
          return next;
        });
        // Open the first failing section, then let the post-commit focus
        // effect move keyboard focus to the actual control.
        const focusId = missingTitle
          ? 'product-title'
          : priceError !== null
            ? 'product-price'
            : missingFile
              ? 'product-files'
              : undefined;
        setOpenSection(
          missingTitle || priceError !== null ? 'details' : 'files',
        );
        if (focusId) setPendingFocusId(focusId);
        // One failure per message, naming only what is actually missing —
        // never the old conflated sentence that blamed title, price and
        // file together when only one of them was missing.
        setError(
          missingBilling
            ? 'Choose Free access or Paid before saving.'
            : missingTitle
              ? 'Add a title before saving.'
              : priceError ?? 'Add one downloadable file before saving.',
        );
        return;
      }
      if (
        product &&
        product.currency.toLowerCase() !== 'etb' &&
        !convertToEtb
      ) {
        if (isCourse) setOpenSection('details');
        setPendingFocusId('product-price');
        setError(
          'Enter the correct ETB price and confirm the currency conversion before saving this product.',
        );
        return;
      }

      if (!actions.beginManualSave()) return;
      saveInFlight.current = true;
      setSaving(true);
      setError(undefined);
      setFieldErrors({});
      setPendingFocusId(null);
      setSubmissionRecovery(null);
      let saved: Product | undefined;
      let saveResponseUncertain = false;

      try {
        const body: Record<string, unknown> = {
          title: title.trim(),
          description: description.trim() || null,
          ...productSearchPayload(state),
          price_cents: priceCents,
          currency: 'etb',
          cover_file_entry_id: coverFileId,
          file_ids: files.map(file => file.id),
          ...sampleRequestPayload(samples),
          biolink_ids: biolinkIds,
          type: effectiveType,
          ...(product && aiCopyApproval?.productId === product.id
            ? {ai_copy_source_fingerprint: aiCopyApproval.sourceFingerprint,
                ...(aiCopyApproval.draft ? {
                  ai_copy_draft_id: aiCopyApproval.draft.draftId,
                  ai_copy_draft_version: aiCopyApproval.draft.draftVersion,
                } : {}),
              }
            : {}),
        };
        // For courses, file_ids is optional — send empty array as-is, backend allows it
        const response = product
          ? await apiClient.put(`/api/v1/items/${product.id}`, body)
          : await apiClient.post('/api/v1/items', body);
        saved = response.data.data as Product;
        if (!saved || !Number.isSafeInteger(saved.id) || saved.id <= 0) {
          // A 2xx response without a usable ID is not proof that a POST did
          // not create a record; never blindly repeat it.
          saved = undefined;
          saveResponseUncertain = true;
          throw new Error('Saved product response missing an ID');
        }
        actions.confirmPersisted(state, aiCopyApproval?.sourceFingerprint);
        setProduct(saved);
        // P1-F: a manual save on an already-saved draft produced no visible
        // change at all — the "Draft saved" indicator was already there.
        // Announce the save as an event, the way the list page and course
        // builder do. Skipped when submitting: that flow navigates away.
        if (!submitAfterSave) toast.positive(trans({message: 'Draft saved'}));

        if (submitAfterSave) {
          setSubmitting(true);
          await apiClient.post(`/api/v1/items/${saved.id}/submit`);
        }

        if (isCourse || saved.type === 'course') {
          navigate(`/dashboard/items/${saved.id}/course`, {
            replace: true,
          });
        } else {
          navigate(`/dashboard/items/${saved.id}/edit`, {replace: true});
        }
        if (submitAfterSave) navigate('/dashboard/items');
      } catch (reason) {
        if (
          aiCopyApproval &&
          (reason as {response?: {status?: number}})?.response?.status === 409
        ) {
          actions.markAiCopyConflict();
        }
        const validationErrors = getValidationErrors(reason);
        const savedBeforeSubmitFailure = Boolean(saved && submitAfterSave);
        const unconfirmedNetworkResponse = isUncertainMutationOutcome(reason);
        if (savedBeforeSubmitFailure && saved) {
          const recovery: SubmissionRecovery = unconfirmedNetworkResponse
            ? 'uncertain'
            : 'failed';
          if (recovery === 'uncertain') mutationUncertain.current = true;
          if (!productId) {
            // The product already has a server ID. Move from /new to /edit
            // before a refresh or retry could issue a second create POST.
            navigate(`/dashboard/items/${saved.id}/edit`, {
              replace: true,
              state: {
                productSubmissionRecovery: recovery,
                productSubmissionErrors: validationErrors,
              },
            });
            return;
          }
          setSubmissionRecovery(recovery);
        } else if (!productId && !product && (unconfirmedNetworkResponse || saveResponseUncertain)) {
          // An unacknowledged create POST may have committed. Block another
          // POST until the creator checks the server's item list.
          mutationUncertain.current = true;
          setCreationUncertain(true);
        } else if (!Object.keys(validationErrors).length) {
          setError(
            aiCopyApproval &&
              (reason as {response?: {status?: number}})?.response?.status === 409
              ? 'This product changed after you approved AI copy. Your local edits are preserved. Copy them before refreshing, then generate a new suggestion.'
              : productSaveErrorMessage(reason, false),
          );
        }

        if (Object.keys(validationErrors).length) {
          setFieldErrors(validationErrors);
          const focusId = firstInvalidFieldId(validationErrors);
          if (isCourse) {
            setOpenSection(
              validationErrors.sample_file_ids || validationErrors.sample_titles
                ? 'previews'
                : validationErrors.file_ids ? 'files' : 'details',
            );
          } else {
            // Keep the first invalid field reachable even when errors also
            // include SEO settings. The dialog is itself a focus trap.
            setSeoOpen(focusId
              ? focusId.startsWith('product-search-')
              : hasSeoErrors(validationErrors));
          }
          if (focusId) setPendingFocusId(focusId);
        }
      } finally {
        saveInFlight.current = false;
        actions.endManualSave();
        setSaving(false);
        setSubmitting(false);
      }
    },
    [
      biolinkIds,
      state,
      actions.confirmPersisted,
      actions.beginManualSave,
      actions.endManualSave,
      hasPendingUploads,
      actions.markAiCopyConflict,
      aiCopyApproval,
      aiCopySaveConflict,
      creationUncertain,
      submissionRecovery,
      convertToEtb,
      coverFileId,
      description,
      files,
      samples,
      navigate,
      effectiveBilling,
      price,
      product,
      productId,
      productType,
      title,
    ],
  );

  const previewKind = sampleSectionKind(effectiveFileType);
  const sectionOrder = useMemo<ProductSetupSection[]>(
    () => [
      'details',
      'files',
      ...(previewKind ? ['previews'] : []),
      'bio-pages',
    ],
    [previewKind],
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        void save(false);
      }
      if (e.key === 'ArrowDown' && e.altKey) {
        e.preventDefault();
        setOpenSection(current => {
          const idx = sectionOrder.indexOf(current ?? 'details');
          return sectionOrder[Math.min(idx + 1, sectionOrder.length - 1)];
        });
      }
      if (e.key === 'ArrowUp' && e.altKey) {
        e.preventDefault();
        setOpenSection(current => {
          const idx = sectionOrder.indexOf(current ?? 'details');
          return sectionOrder[Math.max(idx - 1, 0)];
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [save, sectionOrder]);

  const remove = async (): Promise<boolean> => {
    if (!product || hasPendingUploads || !actions.beginManualSave()) return false;

    setSaving(true);
    try {
      await apiClient.delete(`/api/v1/items/${product.id}`);
      navigate('/dashboard/items');
      return true;
    } catch {
      setError('Unable to delete product.');
      return false;
    } finally {
      actions.endManualSave();
      setSaving(false);
    }
  };

  const isSectionComplete = (section: ProductSetupSection) => {
    const isCourse = productType === 'course';
    if (section === 'details') return title.trim().length > 0;
    if (section === 'files') return isCourse ? true : files.length > 0;
    if (section === 'pricing') return !!effectiveBilling &&
      (effectiveBilling === 'free' || (parseEtbToCents(price) ?? 0) > 0);
    return true;
  };

  const progressSections: ProductSetupSection[] = ['details', 'files', 'pricing'];
  const completedSections = progressSections.filter(isSectionComplete).length;
  const canSubmit =
    !product || product.status === 'draft' || product.status === 'rejected';
  const unavailable = !!productId && (!product || String(product.id) !== productId);

  const handleBillingChange = (mode: BillingMode) => {
    setBillingChoice(mode);
    actions.setPrice(priceForBillingMode(price, mode));
    setFieldErrors(current => {
      const next = {...current};
      delete next.price_cents;
      return next;
    });
  };

  const detailsFields = (
    <DetailsPanel
      productType={effectiveFileType}
      title={title}
      description={description}
      productId={product?.id}
      price={price}
      billingMode={effectiveBilling}
      onBillingModeChange={handleBillingChange}
      coverUrl={coverUrl}
      onTitleChange={actions.setTitle}
      onDescriptionChange={actions.setDescription}
      onAiDescriptionApproved={actions.approveAiDescription}
      onPriceChange={actions.setPrice}
      legacyCurrency={product?.currency}
      convertToEtb={convertToEtb}
      onConvertToEtbChange={setConvertToEtb}
      onCoverChange={actions.setCover}
      errors={fieldErrors}
      validateField={validateField}
      hidePricing={effectiveFileType !== 'course'}
    />
  );

  const searchFields = (
    <ProductSearchSettings
      inputId="product-search"
      value={{
        seoNoindex: state.seoNoindex ?? false,
        seoTitle: state.seoTitle ?? '',
        seoDescription: state.seoDescription ?? '',
      }}
      onChange={actions.setSearchText}
      title={title}
      description={description}
      coverUrl={coverUrl}
      storefront={biolinks.find(store => biolinkIds.includes(store.id))}
      productId={product?.id}
      errors={fieldErrors}
    />
  );

  const pricingFields = (
    <PricingFields
      price={price}
      billingMode={effectiveBilling}
      onBillingModeChange={handleBillingChange}
      onPriceChange={actions.setPrice}
      legacyCurrency={product?.currency}
      convertToEtb={convertToEtb}
      onConvertToEtbChange={setConvertToEtb}
      errors={fieldErrors}
      validateField={validateField}
      condensed
    />
  );

  const privateFileFields = (
    <FilesPanel
      files={files}
      dense={effectiveFileType !== 'course'}
      accept={fileAccept}
      hint={fileHint}
      onUploaded={file => {
        if (!files.some(item => item.id === file.id)) {
          actions.setFiles([...files, file]);
        }
      }}
      onRemove={id => actions.setFiles(files.filter(file => file.id !== id))}
      error={fieldErrors.file_ids}
    />
  );

  const sampleFields = previewKind ? (
    <ProductSampleFields
      kind={previewKind}
      productType={
        effectiveFileType === 'digital'
          ? 'digital'
          : effectiveFileType === 'ebook'
            ? 'ebook'
            : undefined
      }
      samples={samples}
      onChange={actions.setSamples}
      error={fieldErrors.sample_file_ids || fieldErrors.sample_titles}
    />
  ) : null;

  const storefrontFields = (
    <BioPagesPanel
      biolinks={biolinks}
      selectedIds={biolinkIds}
      onChange={actions.setBiolinkIds}
      loadStatus={storefrontLoadStatus}
      onRetry={() => setStorefrontRetry(current => current + 1)}
    />
  );

  const statusBadge =
    !loading && !unavailable && product && product.status !== 'draft'
      ? (() => {
          const reviewState = resolveProductReviewState(
            product.status,
            product.has_pending_update === true,
          );
          if (reviewState === 'approved') {
            return (
              <Badge
                variant="positive"
                className="shrink-0"
                aria-label={trans({message: 'Approved'})}
              >
                <CheckIcon data-icon="inline-start" aria-hidden="true" />
                <Trans message="Approved" />
              </Badge>
            );
          }
          if (reviewState === 'approved_update_review') {
            return (
              <Badge
                variant="warning"
                className="shrink-0"
                aria-label={trans({message: 'Approved · update under review'})}
              >
                <Clock3Icon data-icon="inline-start" aria-hidden="true" />
                <Trans message="Approved · update under review" />
              </Badge>
            );
          }
          if (reviewState === 'pending_approval') {
            return (
              <Badge
                variant="warning"
                className="shrink-0"
                aria-label={trans({message: 'In review'})}
              >
                <Clock3Icon data-icon="inline-start" aria-hidden="true" />
                <Trans message="In review" />
              </Badge>
            );
          }
          if (reviewState === 'rejected') {
            return (
              <Badge
                variant="destructive"
                className="shrink-0"
                aria-label={trans({message: 'Needs changes'})}
              >
                <TriangleAlertIcon data-icon="inline-start" aria-hidden="true" />
                <Trans message="Needs changes" />
              </Badge>
            );
          }
          if (reviewState === 'archived') {
            return (
              <Badge
                variant="secondary"
                className="shrink-0"
                aria-label={trans({message: 'Archived'})}
              >
                <Trans message="Archived" />
              </Badge>
            );
          }
          return null;
        })()
      : null;

  // P1-E: autosave never validates, so an existing draft can be persisted
  // without its file or below the minimum price — `submit()` is the only
  // backstop. Manual Save can never produce this state (its guard blocks
  // it), so a persisted-but-invalid draft means autosave saved it. Surface
  // that instead of a plain "Draft saved". The defect is derived from the
  // same state the draft PUT sends: file_ids exactly, and the price only
  // when it is a finite number — a blank price is dropped by the server and
  // the old price is kept, so it is not a defect.
  const pricePolicy = getProductPricePolicy();
  const persistedPriceError =
    effectiveBilling === 'paid' && Number.isFinite(Number(price))
      ? paidPriceError(Math.round(Number(price) * 100), pricePolicy)
      : null;
  const persistedDraftDefect =
    product?.status === 'draft' &&
    autoSaveState === 'saved' &&
    !dirty &&
    !saving
      ? effectiveFileType !== 'course' && !files.length
        ? 'file'
        : effectiveBilling === 'free' && !pricePolicy.freeProductsAllowed
          ? 'free'
          : persistedPriceError !== null
            ? 'price'
            : null
      : null;

  const saveIndicator =
    !loading &&
    !unavailable &&
    (effectiveFileType === 'course' || !!product || saving || creationUncertain) ? (
      <span
        role="status"
        aria-live="polite"
        className="sr-only shrink-0 text-xs text-muted-foreground sm:not-sr-only"
      >
        {saving ? (
          <Trans message="Saving changes..." />
        ) : hasPendingUploads ? (
          <Trans message="Uploading files. Wait before saving." />
        ) : creationUncertain ? (
          <Trans message="Creation outcome unconfirmed" />
        ) : !product ? (
          <Trans message="Not saved yet" />
        ) : product.status === 'draft' && aiCopySaveConflict ? (
          <Trans message="Product changed — AI copy was not saved." />
        ) : product.status === 'draft' && autoSavePending ? (
          <Trans message="Saving draft..." />
        ) : product.status === 'draft' && autoSaveState === 'failed' ? (
          <Trans message="Autosave failed. Changes are still on this page." />
        ) : persistedDraftDefect === 'file' ? (
          <Trans message="Draft saved — file missing" />
        ) : persistedDraftDefect === 'price' ? (
          <Trans message="Draft saved — price below minimum" />
        ) : persistedDraftDefect === 'free' ? (
          <Trans message="Draft saved — free not allowed" />
        ) : dirty ? (
          <Trans message="Unsaved changes" />
        ) : product.status === 'draft' ? (
          <Trans message="Draft saved" />
        ) : (
          <Trans message="No unsaved changes" />
        )}
      </span>
    ) : null;

  return (
    <DashboardLayout.MainSection>
      <DashboardLayout.SectionHeader className="max-lg:h-auto max-lg:flex-wrap max-lg:gap-2 max-lg:py-2 max-sm:h-14 max-sm:flex-nowrap max-sm:py-0">
        <DashboardLayout.SidebarToggle />
        <h1 className="sr-only">{pageTitle}</h1>
        <div className="me-auto flex min-w-0 flex-1 items-center gap-2.5">
          <Breadcrumb.Root className="me-auto w-auto min-w-0">
            <Breadcrumb.Item className="max-sm:hidden">
              <Breadcrumb.Link to="/dashboard/items">
                <Trans message="All products" />
              </Breadcrumb.Link>
            </Breadcrumb.Item>
            <Breadcrumb.Separator className="max-sm:hidden" />
            <Breadcrumb.Item className="max-sm:min-w-0">
              <Breadcrumb.Page className="font-semibold max-sm:block max-sm:min-w-0 max-sm:truncate">
                {pageTitle}
              </Breadcrumb.Page>
            </Breadcrumb.Item>
          </Breadcrumb.Root>
          {statusBadge}
          {saveIndicator}
        </div>
        <div className="ms-auto flex shrink-0 items-center gap-2 max-sm:ms-0 max-sm:gap-1.5">
          <div className="hidden items-center gap-2 lg:flex">
            {effectiveFileType !== 'course' && (
              <Button
                variant="outline"
                size="sm"
                aria-label={trans({message: 'SEO'})}
                onClick={() => setSeoOpen(true)}
              >
                <SearchIcon data-icon="inline-start" aria-hidden="true" />
                <Trans message="SEO" />
              </Button>
            )}
            {effectiveFileType !== 'course' && (
              <Button
                variant="outline"
                size="sm"
                aria-label={trans({message: 'Preview'})}
                onClick={() => setPreviewOpen(true)}
              >
                <EyeIcon data-icon="inline-start" aria-hidden="true" />
                <Trans message="Preview" />
              </Button>
            )}
            {product && (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={saving || hasPendingUploads || autoSavePending}
                aria-label={trans({message: 'Delete'})}
                onClick={() => setDeleteDialogOpen(true)}
              >
                <Trash2Icon data-icon="inline-start" aria-hidden="true" />
                <Trans message="Delete" />
              </Button>
            )}
          </div>
          {(effectiveFileType !== 'course' || product) && (
            <Dropdown.Root>
              <Dropdown.Trigger
                render={
                  <Button
                    aria-label={trans({message: 'Product actions'})}
                    size="icon-sm"
                    variant="outline"
                    className="size-11 lg:hidden"
                  >
                    <MoreHorizontalIcon aria-hidden="true" />
                  </Button>
                }
              />
              <Dropdown.Content align="end">
                {effectiveFileType !== 'course' && (
                  <Dropdown.Item onClick={() => setSeoOpen(true)}>
                    <SearchIcon aria-hidden="true" />
                    <Trans message="SEO" />
                  </Dropdown.Item>
                )}
                {effectiveFileType !== 'course' && (
                  <Dropdown.Item onClick={() => setPreviewOpen(true)}>
                    <EyeIcon aria-hidden="true" />
                    <Trans message="Preview" />
                  </Dropdown.Item>
                )}
                {product && (
                  <Dropdown.Item
                    variant="destructive"
                    disabled={saving || hasPendingUploads || autoSavePending}
                    onClick={() => setDeleteDialogOpen(true)}
                  >
                    <Trash2Icon aria-hidden="true" />
                    <Trans message="Delete" />
                  </Dropdown.Item>
                )}
              </Dropdown.Content>
            </Dropdown.Root>
          )}
          <Button
            variant="outline"
            size="sm"
            className="max-sm:size-11 max-sm:px-0"
            disabled={saving || hasPendingUploads || autoSavePending || submitting || unavailable || creationUncertain || submissionRecovery === 'uncertain'}
            aria-label={
              saving
                ? trans({message: 'Saving...'})
                : trans({message: 'Save draft'})
            }
            onClick={() => void save(false)}
          >
            {saving ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <SaveIcon className="size-4" aria-hidden="true" />
            )}
            <span className="max-sm:hidden">
              {saving ? (
                <Trans message="Saving..." />
              ) : (
                <Trans message="Save draft" />
              )}
            </span>
          </Button>
          <Button
            size="sm"
            className="max-sm:size-11 max-sm:px-0"
            disabled={saving || hasPendingUploads || autoSavePending || submitting || unavailable || !canSubmit || creationUncertain || submissionRecovery === 'uncertain'}
            aria-label={
              submitting
                ? trans({message: 'Submitting...'})
                : trans({message: 'Submit for review'})
            }
            onClick={() => void save(true)}
          >
            {submitting ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <SendIcon className="size-4" aria-hidden="true" />
            )}
            <span className="max-sm:hidden">
              {submitting ? (
                <Trans message="Submitting..." />
              ) : (
                <Trans message="Submit for review" />
              )}
            </span>
          </Button>
        </div>
      </DashboardLayout.SectionHeader>

      <DashboardLayout.SectionContent className="overflow-y-auto" inert={saving} aria-busy={saving}>
        <div className="mx-auto w-full max-w-6xl py-3 sm:py-4">
          <div className="mb-3 flex flex-col gap-2.5 empty:hidden">
          {!loading && !unavailable && product?.status === 'draft' && autoSaveState === 'failed' && dirty && (
            <Alert.Root variant="warning" role="alert" fillStyle="subtleFill">
              <TriangleAlertIcon aria-hidden="true" />
              <Alert.Description className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <Trans message="Autosave failed. Changes are still on this page." />
                </span>
                <Button type="button" variant="outline" size="sm" onClick={() => actions.autoSave()}>
                  <Trans message="Retry save" />
                </Button>
              </Alert.Description>
            </Alert.Root>
          )}
          {persistedDraftDefect && (
            <Alert.Root variant="warning" role="alert" fillStyle="subtleFill">
              <TriangleAlertIcon aria-hidden="true" />
              <Alert.Description>
                {persistedDraftDefect === 'file' ? (
                  <Trans message="This draft was saved, but it can't be submitted yet. Add one downloadable file in the Files section." />
                ) : persistedDraftDefect === 'free' ? (
                  <Trans message="This draft was saved, but it can't be submitted yet. Free products are not allowed on this platform." />
                ) : (
                  <>
                    <Trans message="This draft was saved, but it can't be submitted yet." />{' '}
                    {persistedPriceError}
                  </>
                )}
              </Alert.Description>
            </Alert.Root>
          )}
          {aiCopySaveConflict && (
            <Alert.Root variant="warning" role="alert" fillStyle="subtleFill">
              <TriangleAlertIcon aria-hidden="true" />
              <Alert.Description>
                <Trans message="The product changed after AI copy approval. Autosave is stopped and your edits are still here. Copy your wording before refreshing, then generate a fresh suggestion." />
              </Alert.Description>
            </Alert.Root>
          )}
          {(creationUncertain || submissionRecovery) && (
            <Alert.Root variant="warning" role="alert" fillStyle="subtleFill">
              <TriangleAlertIcon aria-hidden="true" />
              <Alert.Description className="flex flex-col items-start gap-2">
                {creationUncertain ? (
                  <Trans message="We could not confirm whether the product was created. Check My Items before creating it again." />
                ) : submissionRecovery === 'uncertain' ? (
                  <Trans message="Draft saved, but we could not confirm submission. Check My Items before submitting again." />
                ) : (
                  <Trans message="Draft saved, but submission failed. Fix the issue and try again." />
                )}
                {(creationUncertain || submissionRecovery === 'uncertain') && (
                  <Button type="button" size="sm" variant="outline" render={<Link to="/dashboard/items" />}>
                    <Trans message="Check My Items" />
                  </Button>
                )}
              </Alert.Description>
            </Alert.Root>
          )}
          {productLoadForbidden && !loading && (
            <Alert.Root role="alert" variant="destructive" fillStyle="subtleFill">
              <TriangleAlertIcon />
              <Alert.Title>
                <Trans message="This product belongs to another account or workspace" />
              </Alert.Title>
              <Alert.Description className="flex flex-col items-start gap-2">
                <span>
                  {user && activeWorkspace ? (
                    <Trans
                      message="You're signed in as :name in the :workspace workspace. This product belongs to a different account or workspace, so it can't be opened here."
                      values={{
                        name: user.name ?? user.email,
                        workspace: activeWorkspace.name,
                      }}
                    />
                  ) : (
                    <Trans message="This product belongs to a different account or workspace, so it can't be opened here." />
                  )}
                </span>
                <span className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" render={<Link to="/dashboard/items" />}>
                    <Trans message="Open My Products" />
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => logout.mutate()}>
                    <Trans message="Switch account" />
                  </Button>
                </span>
              </Alert.Description>
            </Alert.Root>
          )}
          {error && (
            <Alert.Root
              role="alert"
              variant="destructive"
              fillStyle="subtleFill"
            >
              <TriangleAlertIcon />
              <Alert.Description>{error}</Alert.Description>
            </Alert.Root>
          )}

          {unavailable && !loading && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="self-start"
              onClick={() => setProductLoadRetry(current => current + 1)}
            >
              <Trans message="Retry loading product" />
            </Button>
          )}

          {product?.status === 'approved' && product.has_pending_update === true && (
            <Alert.Root variant="warning" fillStyle="subtleFill">
              <Clock3Icon />
              <Alert.Description>
                <Trans message="This product remains approved while an update is under review." />
              </Alert.Description>
            </Alert.Root>
          )}

          {product?.status === 'approved' && dirty && product.has_pending_update !== true && (
            <Alert.Root variant="warning" fillStyle="subtleFill">
              <TriangleAlertIcon />
              <Alert.Description>
                <Trans message="Changes to approved products may require review. The published version remains available during review." />
              </Alert.Description>
            </Alert.Root>
          )}

          {product && biolinkIds.length > 0 && product.status !== 'approved' && (
            <Alert.Root className="border-primary/20 bg-primary/5">
              <Link2Icon />
              <Alert.Description>
                <Trans message="Storefronts selected. This product cannot appear publicly until it is approved." />
              </Alert.Description>
            </Alert.Root>
          )}

          {(productType === 'course' || product?.type === 'course') && (
            <Alert.Root className="border-primary/20 bg-primary/5">
              <GraduationCapIcon />
              <Alert.Title>
                <Trans message="Course product" />
              </Alert.Title>
              <Alert.Description className="flex flex-wrap items-center gap-2">
                <span>
                  <Trans message="After saving, you'll build your curriculum in the course builder." />
                </span>
                {product && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      navigate(`/dashboard/items/${product.id}/course`)
                    }
                  >
                    <GraduationCapIcon />
                    <Trans message="Open course builder" />
                  </Button>
                )}
              </Alert.Description>
            </Alert.Root>
          )}
          </div>

          {loading ? (
            effectiveFileType === 'course' ? (
              <>
                <div className="flex flex-col gap-4">
                  <DetailsSkeleton />
                  <FilesSkeleton />
                  <BioPagesSkeleton />
                </div>
                <aside className="min-w-0 lg:sticky lg:top-6">
                  <PreviewSkeleton />
                </aside>
              </>
            ) : (
              <NonCourseEditorSkeleton />
            )
          ) : unavailable ? null : effectiveFileType === 'digital' ? (
            <DigitalProductEditor
              details={detailsFields}
              files={privateFileFields}
              sample={sampleFields}
              pricing={pricingFields}
              storefront={storefrontFields}
            />
          ) : effectiveFileType === 'ebook' ? (
            <EbookEditor
              details={detailsFields}
              files={privateFileFields}
              sample={sampleFields}
              pricing={pricingFields}
              storefront={storefrontFields}
            />
          ) : effectiveFileType === 'audio' ? (
            <AudioEditor
              details={detailsFields}
              files={privateFileFields}
              sample={sampleFields}
              pricing={pricingFields}
              storefront={storefrontFields}
            />
          ) : (
            <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_26rem] xl:gap-6">
              <div className="flex min-w-0 flex-col gap-4">
                <ProductFormProgress
                  completed={completedSections}
                  total={progressSections.length}
                />

                <Accordion.Root
                  variant="bordered"
                  value={openSection ? [openSection] : []}
                  onValueChange={value =>
                    setOpenSection(
                      (value[0] as ProductSetupSection | undefined) ?? null,
                    )
                  }
                >
                  {sectionOrder.map(section => {
                    if (section === 'previews' && previewKind) {
                      return (
                        <ProductFormSection
                          key={section}
                          id={section}
                          title={
                            previewKind === 'audio' ? (
                              <Trans message="Preview tracks" />
                            ) : (
                              <Trans message="Sample PDF" />
                            )
                          }
                          description={
                            previewKind === 'audio' ? (
                              <Trans message="Free preview audio" />
                            ) : (
                              <Trans message="Buyers can read this sample before they buy." />
                            )
                          }
                          icon={previewKind === 'audio' ? HeadphonesIcon : FileTextIcon}
                          isComplete
                          count={samples.length}
                          hasError={
                            !!(
                              fieldErrors.sample_file_ids ||
                              fieldErrors.sample_titles
                            )
                          }
                        >
                          <ProductSampleFields
                            kind={previewKind}
                            samples={samples}
                            onChange={actions.setSamples}
                            error={
                              fieldErrors.sample_file_ids ||
                              fieldErrors.sample_titles
                            }
                          />
                        </ProductFormSection>
                      );
                    }

                    const meta = SECTION_META[section as keyof typeof SECTION_META];

                    return (
                      <ProductFormSection
                        key={section}
                        id={section}
                        title={
                          section === 'files' && previewKind === 'audio' ? (
                            <Trans message="Files buyers get after purchase" />
                          ) : (
                            meta.label
                          )
                        }
                        description={
                          section === 'files' && previewKind === 'audio' ? (
                            <Trans message="These files stay private until someone buys." />
                          ) : (
                            meta.description
                          )
                        }
                        icon={meta.icon}
                        isComplete={isSectionComplete(section)}
                        count={
                          section === 'files'
                            ? files.length
                            : section === 'bio-pages'
                              ? biolinkIds.length
                              : null
                        }
                        hasError={
                          section === 'details'
                            ? !!(
                                fieldErrors.title || fieldErrors.price_cents
                              )
                            : section === 'files'
                              ? !!fieldErrors.file_ids
                              : false
                        }
                      >
                        {section === 'details' && (
                          <DetailsPanel
                            productType={effectiveFileType}
                            title={title}
                            description={description}
                            productId={product?.id}
                            price={price}
                            billingMode={effectiveBilling}
                            onBillingModeChange={mode => {
                              setBillingChoice(mode);
                              actions.setPrice(priceForBillingMode(price, mode));
                              setFieldErrors(current => {const next = {...current}; delete next.price_cents; return next;});
                            }}
                            coverUrl={coverUrl}
                            onTitleChange={actions.setTitle}
                            onDescriptionChange={actions.setDescription}
                            onAiDescriptionApproved={actions.approveAiDescription}
                            onPriceChange={actions.setPrice}
                            legacyCurrency={product?.currency}
                            convertToEtb={convertToEtb}
                            onConvertToEtbChange={setConvertToEtb}
                            onCoverChange={actions.setCover}
                            errors={fieldErrors}
                            validateField={validateField}
                          />
                        )}
                        {section === 'files' && (
                          <FilesPanel
                            files={files}
                            accept={fileAccept}
                            hint={fileHint}
                            onUploaded={file => {
                              if (
                                !files.some(item => item.id === file.id)
                              ) {
                                actions.setFiles([...files, file]);
                              }
                            }}
                            onRemove={id =>
                              actions.setFiles(
                                files.filter(file => file.id !== id),
                              )
                            }
                            error={fieldErrors.file_ids}
                          />
                        )}
                        {section === 'bio-pages' && (
                          <BioPagesPanel
                            biolinks={biolinks}
                            selectedIds={biolinkIds}
                            onChange={actions.setBiolinkIds}
                            loadStatus={storefrontLoadStatus}
                            onRetry={() => setStorefrontRetry(current => current + 1)}
                          />
                        )}
                      </ProductFormSection>
                    );
                  })}
                </Accordion.Root>
              </div>

              <aside className="min-w-0 lg:sticky lg:top-6">
                <ProductPreview />
              </aside>
            </div>
          )}
        </div>
      </DashboardLayout.SectionContent>

      <ProductPreviewDialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <StorefrontProductPreview
          store={biolinks.find(store => biolinkIds.includes(store.id))}
          draft={{title: title.trim() || trans({message: 'Your digital product'}), description,
            priceCents: previewPriceCents(price), freeAccess: effectiveBilling === 'free', currency: product?.currency ?? 'ETB',
            type: productType ?? 'digital', coverUrl, fileCount: files.length,
            samples: samples.map(sample => ({kind: productType === 'audio' ? 'audio' : 'pdf', title: sample.title || sample.name}))}}
        />
      </ProductPreviewDialog>

      <Dialog.Root open={seoOpen} onOpenChange={setSeoOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop />
          <Dialog.Content className="gap-3 p-4 sm:max-w-xl sm:gap-4 sm:p-5">
            <Dialog.Header>
              <Dialog.Title>
                <Trans message="Search and sharing" />
              </Dialog.Title>
              <Dialog.Description>
                <Trans message="Control how this product appears in search results and link previews." />
              </Dialog.Description>
            </Dialog.Header>
            <Dialog.Body inert={saving} className="-mx-4 max-h-[70dvh] min-h-0 overflow-y-auto px-4 sm:-mx-5 sm:px-5">
              {searchFields}
            </Dialog.Body>
            <Dialog.Footer className="-mx-4 -mb-4 px-4 pb-4 sm:-mx-5 sm:-mb-5 sm:px-5 sm:pb-5">
              <p className="me-auto text-sm text-muted-foreground">
                <Trans message="Changes are kept in this form. Save the draft to apply them." />
              </p>
              <Dialog.CloseButton render={<Button variant="outline" />}>
                <Trans message="Done" />
              </Dialog.CloseButton>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <AlertDialog.Root
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
      >
        <AlertDialog.Portal>
          <AlertDialog.Backdrop />
          <AlertDialog.Content size="sm">
            <AlertDialog.Header>
              <AlertDialog.Media className="bg-destructive/10 text-destructive">
                <Trash2Icon />
              </AlertDialog.Media>
              <AlertDialog.Title>
                <Trans message="Delete this product?" />
              </AlertDialog.Title>
              <AlertDialog.Description>
                <Trans message="This removes the product from every storefront. This action cannot be undone." />
              </AlertDialog.Description>
            </AlertDialog.Header>
            <AlertDialog.Footer>
              <AlertDialog.Cancel disabled={saving}>
                <Trans message="Cancel" />
              </AlertDialog.Cancel>
              <AlertDialog.Action
                color="danger"
                disabled={saving || hasPendingUploads || autoSavePending}
                onClick={async () => {
                  if (await remove()) {
                    setDeleteDialogOpen(false);
                  }
                }}
              >
                {saving ? (
                  <Trans message="Deleting..." />
                ) : (
                  <Trans message="Delete product" />
                )}
              </AlertDialog.Action>
            </AlertDialog.Footer>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </DashboardLayout.MainSection>
  );
}

/* ─── Details Panel ── */

type ProductDetailsCopy = {
  titleLabel: string;
  titlePlaceholder: string;
  titleDescription?: string;
  descriptionHint?: string;
  coverLabel: string;
};

const PRODUCT_DETAILS_COPY: Record<'digital' | 'ebook' | 'audio' | 'course', ProductDetailsCopy> = {
  digital: {
    titleLabel: 'Product title',
    titlePlaceholder: 'My digital guide',
    coverLabel: 'Cover image',
  },
  ebook: {
    titleLabel: 'Book title',
    titlePlaceholder: 'e.g. Modern Ethiopian Coffee Guide',
    coverLabel: 'Book cover',
  },
  audio: {
    titleLabel: 'Audio title',
    titlePlaceholder: 'e.g. Morning Focus Soundscapes',
    coverLabel: 'Cover artwork',
  },
  course: {
    titleLabel: 'Product title',
    titlePlaceholder: 'My digital guide',
    titleDescription: 'Choose a clear title customers can easily understand.',
    descriptionHint: 'Describe what customers will receive.',
    coverLabel: 'Cover image',
  },
};

function DetailsPanel({
  productType = 'digital',
  title,
  description,
  productId,
  price,
  billingMode,
  onBillingModeChange,
  coverUrl,
  onTitleChange,
  onDescriptionChange,
  onAiDescriptionApproved,
  onPriceChange,
  legacyCurrency,
  convertToEtb,
  onConvertToEtbChange,
  onCoverChange,
  errors,
  hidePricing = false,
}: {
  productType?: 'digital' | 'ebook' | 'audio' | 'course';
  title: string;
  description: string;
  productId?: number;
  price: string;
  billingMode: BillingMode | null;
  onBillingModeChange: (mode: BillingMode) => void;
  coverUrl: string;
  onTitleChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onAiDescriptionApproved: (description: string, fingerprint: string, draft?: CopyDraftIdentity) => void;
  onPriceChange: (value: string) => void;
  legacyCurrency?: string;
  convertToEtb: boolean;
  onConvertToEtbChange: (value: boolean) => void;
  onCoverChange: (url: string, entry?: {id: number}) => void;
  errors: FieldErrors;
  hidePricing?: boolean;
  validateField: (field: string, value: string) => void;
}) {
  const {validateField} = arguments[0] as {validateField: (field: string, value: string) => void};
  const {trans} = useTrans();
  const [copyRevision, setCopyRevision] = useState(0);
  const copy = PRODUCT_DETAILS_COPY[productType];
  return (
    <div className="flex flex-col gap-4">
      <ProductFormField
        label={copy.titleLabel}
        description={copy.titleDescription}
        error={errors.title}
        htmlFor="product-title"
        required
        onBlur={() => validateField('title', title)}
      >
        <Input
          id="product-title"
          aria-invalid={!!errors.title}
          aria-errormessage={errors.title ? "product-title-error" : undefined}
          value={title}
          maxLength={160}
          onChange={event => onTitleChange(event.target.value)}
          placeholder={trans({message: copy.titlePlaceholder})}
        />
      </ProductFormField>

      {!hidePricing && (
        <PricingFields
          price={price}
          billingMode={billingMode}
          onBillingModeChange={onBillingModeChange}
          onPriceChange={onPriceChange}
          legacyCurrency={legacyCurrency}
          convertToEtb={convertToEtb}
          onConvertToEtbChange={onConvertToEtbChange}
          errors={errors}
          validateField={validateField}
        />
      )}

      <ProductFormField
        label="Description"
        description={copy.descriptionHint}
        error={errors.description}
        htmlFor="product-description"
        onBlur={() => validateField('description', description)}
      >
        <DescriptionEditor
          key={copyRevision}
          value={description}
          invalid={!!errors.description}
          onChange={onDescriptionChange}
        />
      </ProductFormField>
      {productId != null && (
        <ProductAiCopyReview
          productId={productId}
          currentTitle={title}
          currentDescription={description}
          onUseDescription={(candidate, sourceFingerprint, draft) => {
            onAiDescriptionApproved(candidate, sourceFingerprint, draft);
            setCopyRevision(current => current + 1);
          }}
        />
      )}

      <ProductFormField
        label={copy.coverLabel}
        error={errors.cover_file_entry_id}
        htmlFor="product-cover"
      >
        <CreationCoverInput
          value={coverUrl}
          onChange={onCoverChange}
          label={trans({message: copy.coverLabel})}
        />
      </ProductFormField>
    </div>
  );
}

interface PricingFieldsProps {
  condensed?: boolean;
  price: string;
  billingMode: BillingMode | null;
  onBillingModeChange: (mode: BillingMode) => void;
  onPriceChange: (value: string) => void;
  legacyCurrency?: string;
  convertToEtb: boolean;
  onConvertToEtbChange: (value: boolean) => void;
  errors: FieldErrors;
  validateField: (field: string, value: string) => void;
}

function PricingFields({
  condensed = false,
  price,
  billingMode,
  onBillingModeChange,
  onPriceChange,
  legacyCurrency,
  convertToEtb,
  onConvertToEtbChange,
  errors,
  validateField,
}: PricingFieldsProps) {
  // The real minimum comes from the server (bootstrap data). A null
  // minimum means "no minimum" — the hint must never claim ETB 0.
  const pricePolicy = getProductPricePolicy();
  const minPrice = pricePolicy.minPriceCents;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {!condensed && (
          <p className="text-sm font-medium">
            <Trans message="Free or paid?" />
          </p>
        )}
        <BillingModePicker
          compact={condensed}
          value={billingMode}
          onValueChange={mode => {
            if (mode) onBillingModeChange(mode);
          }}
        />
      </div>
      {billingMode === 'free' && !condensed ? (
        <p className="text-sm text-muted-foreground">
          <Trans message="Buyers pay nothing." />
        </p>
      ) : billingMode === 'paid' ? (
      <ProductFormField
        label="Price"
        description={
          condensed
            ? undefined
            : minPrice !== null
              ? `One-time price in ETB. Minimum ${formatEtbAmount(minPrice)}.`
              : 'One-time price in ETB.'
        }
        error={errors.price_cents}
        htmlFor="product-price"
        required
        onBlur={() => validateField('price', price)}
      >
        <InputGroup>
          <InputGroupAddon align="inline-start">
            <InputGroupText>ETB</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput
            id="product-price"
            aria-invalid={!!errors.price_cents}
            aria-errormessage={errors.price_cents ? "product-price-error" : undefined}
            type="number"
            inputMode="decimal"
            min={minPrice !== null ? (minPrice / 100).toFixed(2) : '0'}
            step="0.01"
            value={price}
            onChange={event => onPriceChange(event.target.value)}
            placeholder="0.00"
          />
        </InputGroup>
        {legacyCurrency && legacyCurrency.toLowerCase() !== 'etb' && (
          <label className="mt-2 flex items-start gap-3 rounded-card-sm border border-border/75 bg-muted/30 p-3 text-sm">
            <Checkbox
              checked={convertToEtb}
              onCheckedChange={value => onConvertToEtbChange(value === true)}
            />
            <span className="flex flex-col gap-0.5">
              <span className="block font-medium">
                <Trans message="Convert this product price to ETB" />
              </span>
              <span className="block text-xs text-muted-foreground">
                <Trans message="Set the correct Ethiopian birr amount above. Existing sales remain in their original currency." />
              </span>
            </span>
          </label>
        )}
      </ProductFormField>
      ) : null}


    </div>
  );
}

/* ─ Description Editor ─── */

function DescriptionEditor({
  value,
  invalid = false,
  onChange,
}: {
  value: string;
  invalid?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <TipTapEditorProvider
      extensions={articleEditorTipTapExtensions}
      autoFocus={false}
      initialContent={value}
      onChange={onChange}
    >
      {/* P2 (crit3-B nested-cards): this box is the Description FIELD's
          control — same role as the title/price inputs beside it — so it
          wears the field tokens (`rounded-input` 12px + `border-input`),
          not the card tokens (`rounded-card-sm` 16px + `border-border`)
          that made it read as a third card nested in the section card.
          The boundary stays because an editable surface with a toolbar
          needs one (DESIGN.md field spec), it just stops being card
          chrome. */}
      <div
        id="product-description"
        aria-invalid={invalid || undefined}
        aria-errormessage={invalid ? 'product-description-error' : undefined}
        className={
          invalid
            ? 'overflow-hidden rounded-input border border-destructive transition-colors focus-within:border-transparent focus-within:outline-2 focus-within:outline-solid focus-within:outline-destructive'
            : 'overflow-hidden rounded-input border border-input transition-colors focus-within:border-transparent focus-within:outline-2 focus-within:outline-solid focus-within:outline-ring'
        }
      >
        <div className="no-scrollbar flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-border/60 bg-muted/25 px-1.5 py-1 text-muted-foreground">
          <FormatDropdown />
          <Divider />
          <FontStyleButtons />
          <Divider />
          <ListButtons />
          <Divider />
          <LinkButton />
          <Divider />
          <ClearFormatButton />
        </div>
        <TiptapEditorContent className="prose prose-sm min-h-44 max-w-none px-3 py-2.5 dark:prose-invert" />
      </div>
    </TipTapEditorProvider>
  );
}

/* ── Files Panel ─── */

function fileTypeIcon(extension?: string) {
  const ext = extension?.toLowerCase() ?? '';
  if (ext === 'zip') return FileArchiveIcon;
  if (['pdf', 'epub', 'txt'].includes(ext)) return FileTextIcon;
  if (['mp3', 'm4a', 'wav', 'ogg'].includes(ext)) return HeadphonesIcon;
  return FileIcon;
}

function FilesPanel({
  files,
  dense = false,
  onUploaded,
  onRemove,
  error,
  accept,
  hint,
}: {
  files: FileEntry[];
  dense?: boolean;
  onUploaded: (file: FileEntry) => void;
  onRemove: (id: number) => void;
  error?: string;
  accept?: string;
  hint?: string;
}) {
  const workspaceId = useWorkspaceStore(s => s.activeWorkspace?.id);
  return (
    <div
      className="flex flex-col gap-3"
      id="product-files"
      tabIndex={-1}
      aria-describedby={error ? 'product-files-error' : undefined}
    >
      <SharedFileUploader
        uploadType="digitalProductFiles"
        workspaceId={workspaceId}
        bare
        dense={dense}
        title={dense ? <Trans message="Add files" /> : undefined}
        onUploaded={entry =>
          onUploaded({
            id: entry.id,
            name: entry.name,
            file_size: entry.file_size,
            extension: entry.extension ?? undefined,
          })
        }
        accept={accept}
        hint={hint}
      />
      {error && (
        <p id="product-files-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {!!files.length && (
        <ul className="flex flex-col gap-2">
          {files.map(file => {
            const Icon = fileTypeIcon(file.extension);
            return (
              <li key={file.id}>
                <Attachment state="done" size="sm" className="w-full">
                  <AttachmentMedia>
                    <Icon aria-hidden="true" />
                  </AttachmentMedia>
                  <AttachmentContent>
                    <AttachmentTitle>{file.name}</AttachmentTitle>
                    {file.file_size && (
                      <AttachmentDescription className="tabular-nums">
                        <FormattedBytes bytes={file.file_size} />
                      </AttachmentDescription>
                    )}
                  </AttachmentContent>
                  <AttachmentActions>
                    <AttachmentAction
                      aria-label={`Remove ${file.name}`}
                      onClick={() => onRemove(file.id)}
                    >
                      <Trash2Icon aria-hidden="true" />
                    </AttachmentAction>
                  </AttachmentActions>
                </Attachment>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ─── Bio Pages Panel ─── */

function BioPagesPanel({
  biolinks,
  selectedIds,
  onChange,
  loadStatus,
  onRetry,
}: {
  biolinks: Biolink[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  loadStatus: 'loading' | 'ready' | 'error';
  onRetry: () => void;
}) {
  const {trans} = useTrans();
  if (loadStatus === 'loading') {
    return (
      <div role="status" className="flex flex-col gap-2 py-2">
        <Skeleton className="h-11 w-full max-w-lg rounded-input" />
        <span className="sr-only">
          <Trans message="Loading Storefronts..." />
        </span>
      </div>
    );
  }

  if (loadStatus === 'error') {
    return (
      <div role="status" className="flex flex-col items-start gap-3 py-2">
        <p className="text-sm text-muted-foreground">
          <Trans message="Unable to load Storefronts. Your product can still be saved or submitted. Retry to choose placement." />
        </p>
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          <Trans message="Retry Storefront loading" />
        </Button>
      </div>
    );
  }

  if (!biolinks.length) {
    return (
      <div className="flex flex-col gap-2 py-2 text-sm text-muted-foreground">
        <p>
          <Trans message="You can sell this product directly. Create a Storefront later if you want to display it there." />
        </p>
      </div>
    );
  }

  const setPlacement = (id: number, checked: boolean) => {
    if (selectedIds.includes(id) === checked) return;
    onChange(checked
      ? [...selectedIds, id]
      : selectedIds.filter(selectedId => selectedId !== id));
  };

  if (biolinks.length === 1) {
    const [storefront] = biolinks;
    return (
      <div className="flex flex-col gap-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-input border border-input px-3 py-2 text-sm hover:bg-muted/30">
          <Checkbox
            bindToHookForm={false}
            checked={selectedIds.includes(storefront.id)}
            onCheckedChange={checked => setPlacement(storefront.id, checked)}
            aria-labelledby="product-placement-storefront-name"
          />
          <span className="min-w-0">
            <span id="product-placement-storefront-name" className="block truncate font-medium">
              {storefront.name}
            </span>
            {storefront.short_url && (
              <span className="block truncate text-xs text-muted-foreground">
                {storefront.short_url}
              </span>
            )}
          </span>
        </label>
        <p className="text-xs text-muted-foreground">
          <Trans message="Storefront placement takes effect after approval." />
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <Dropdown.Root>
        <Dropdown.Trigger
          render={
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="flex min-h-11 w-full max-w-lg items-center justify-between gap-3 rounded-input border-input bg-background px-3 text-start font-normal"
            />
          }
          aria-label={trans({message: 'Choose Storefronts'})}
        >
          <span className="min-w-0 flex-1 truncate">
            <Trans message="Choose Storefronts" />
          </span>
          {selectedIds.length > 0 && (
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              <Trans
                message="[one :count selected|other :count selected]"
                values={{count: selectedIds.length}}
              />
            </span>
          )}
          <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </Dropdown.Trigger>
        <Dropdown.Content
          align="start"
          className="max-h-80 w-[var(--anchor-width)] min-w-0 max-w-[var(--available-width)]"
        >
          <Dropdown.Group>
            <Dropdown.GroupLabel className="sr-only">
              <Trans message="Select one or more Storefronts" />
            </Dropdown.GroupLabel>
            {biolinks.map(page => (
              <Dropdown.CheckboxItem
                key={page.id}
                checked={selectedIds.includes(page.id)}
                onCheckedChange={checked => setPlacement(page.id, checked)}
                closeOnClick={false}
                className="min-h-11"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{page.name}</span>
                  {page.short_url && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {page.short_url}
                    </span>
                  )}
                </span>
              </Dropdown.CheckboxItem>
            ))}
          </Dropdown.Group>
        </Dropdown.Content>
      </Dropdown.Root>
      <p className="sr-only" role="status" aria-live="polite">
        {selectedIds.length > 0 ? (
          <Trans
            message="[one :count Storefront selected|other :count Storefronts selected]"
            values={{count: selectedIds.length}}
          />
        ) : (
          <Trans message="No Storefront selected" />
        )}
      </p>
      <p className="text-xs text-muted-foreground">
        <Trans message="Storefront placement takes effect after approval." />
      </p>
    </div>
  );
}

/* ── Skeleton ─── */

/** Match the two-column editor layout to prevent layout shift. */
function NonCourseEditorSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="non-course-editor-skeleton"
      className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,1fr)] lg:gap-6"
    >
      <span className="sr-only"><Trans message="Loading product editor" /></span>
      <div aria-hidden="true" className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 rounded-card bg-card p-5 ring-1 ring-foreground/10">
          <div className="flex flex-col gap-1.5 border-b border-border/60 pb-3">
            <Skeleton className="h-5 w-40 rounded-input" />
            <Skeleton className="h-3.5 w-64 max-w-full rounded-input" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-24 rounded-input" />
            <Skeleton className="h-10 w-full rounded-input" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-28 rounded-input" />
            <Skeleton className="h-44 w-full rounded-input" />
          </div>
          <Skeleton className="aspect-video w-full max-w-lg rounded-input" />
        </div>
        <div className="flex flex-col gap-3 rounded-card bg-card p-5 ring-1 ring-foreground/10">
          <Skeleton className="h-5 w-36 rounded-input" />
          <Skeleton className="h-24 w-full rounded-input" />
        </div>
      </div>
      <div aria-hidden="true" className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 rounded-card bg-card p-5 ring-1 ring-foreground/10">
          <Skeleton className="h-5 w-24 rounded-input" />
          <Skeleton className="h-10 w-full rounded-input" />
          <Skeleton className="h-10 w-full rounded-input" />
        </div>
        <div className="flex flex-col gap-3 rounded-card bg-card p-5 ring-1 ring-foreground/10">
          <Skeleton className="h-5 w-40 rounded-input" />
          <Skeleton className="h-10 w-full rounded-input" />
        </div>
      </div>
    </div>
  );
}

function DetailsSkeleton() {
  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-44 w-full" />
    </div>
  );
}

function FilesSkeleton() {
  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}

function BioPagesSkeleton() {
  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}

function PreviewSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="aspect-video w-full" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-9 w-full" />
    </div>
  );
}

/* ─── Helpers ─── */

function getValidationErrors(reason: unknown): FieldErrors {
  const errors = (reason as {response?: {data?: {errors?: unknown}}})?.response
    ?.data?.errors;

  if (!errors || typeof errors !== 'object') return {};

  return Object.fromEntries(
    Object.entries(errors).flatMap(([field, messages]) =>
      Array.isArray(messages) && typeof messages[0] === 'string'
        ? [[field, messages[0]]]
        : [],
    ),
  );
}
