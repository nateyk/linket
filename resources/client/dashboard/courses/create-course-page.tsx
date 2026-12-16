import {apiClient} from '@common/http/query-client';
import {FileUploadProvider} from '@common/uploads/uploader/file-upload-provider';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Alert} from '@shadcn/alert/alert';
import {Breadcrumb} from '@shadcn/breadcrumb/breadcrumb';
import {Button} from '@shadcn/button/button';
import {InputGroup, InputGroupAddon, InputGroupInput, InputGroupText} from '@shadcn/forms/input-group/input-group';
import {Input} from '@shadcn/forms/input/input';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {isAxiosError} from 'axios';
import {EyeIcon, GraduationCapIcon, TriangleAlertIcon} from 'lucide-react';
import {FormEvent, type ReactNode, useRef, useState} from 'react';
import {Link, useNavigate, useSearchParams} from 'react-router';
import {parseEtbToCents, parseWizardPrefill, priceForBillingMode, type BillingMode} from '../digital-products/product-create-flow';
import {BillingModePicker} from '../digital-products/billing-mode-picker';
import {isUncertainMutationOutcome} from '../digital-products/request-outcome';
import {ProductFormField} from '../digital-products/product-form-field';
import {ProductFormCustomerPreview} from '../digital-products/product-preview';
import {ProductPreviewDialog} from '../digital-products/product-preview-dialog';
import {
  CourseSettingsCoverField,
  CourseSettingsDescriptionField,
  CourseSettingsOutcomesField,
} from './course-settings-fields';

// POST /items returns the DIGITAL PRODUCT resource: the top-level id is the
// product id, and the course id (what /courses/{id} binds) is nested at
// data.course.id — they only coincide in databases where the two tables
// share an auto-increment. See DigitalProductResource + CourseFreeE2ETest.
type CreatedProduct = {id: number};
type Errors = {title?: string; price?: string};
type CourseOutcome = {id: string; text: string};

export function Component() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const prefill = parseWizardPrefill(params);
  const {trans} = useTrans();
  const [billingMode, setBillingMode] = useState<BillingMode | null>(prefill.billing);
  const isFree = billingMode === 'free';
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState(() => prefill.billing === 'free' ? '0' : (prefill.price ?? ''));
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string>();
  const [creating, setCreating] = useState(false);
  const createInFlight = useRef(false);
  const uncertainRequest = useRef(false);
  const [creationUncertain, setCreationUncertain] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  // Inline course settings (Task B): the same shared fields the builder's
  // CourseSettingsDialog renders, filled in before the course exists.
  const [description, setDescription] = useState('');
  const [outcomes, setOutcomes] = useState<CourseOutcome[]>([]);
  const [coverUrl, setCoverUrl] = useState('');
  const [coverFileId, setCoverFileId] = useState<number | null>(null);
  // A focused-then-cleared TipTap editor can emit tag-only HTML (`<p></p>`
  // or an empty paragraph with a trailing break) — meaningful description is
  // the tag-stripped, trimmed text, and BOTH the gate and the PUT body use
  // it so tag-only junk never counts as content or gets stored.
  const descriptionText = description.replace(/<[^>]*>/g, '').trim();
  const createCourse = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // A missing response may mean the server already created the Course.
    // Never repeat a POST in the same form after an uncertain outcome.
    if (createInFlight.current || uncertainRequest.current || creationUncertain) return;
    const next: Errors = {};
    if (!title.trim()) next.title = 'Add a course title.';
    if (!billingMode) next.price = trans({message: 'Choose Free access or Paid.'});
    // Paid must mean a real price: mirror the wizard's cents > 0 gate so an
    // empty (or zero) field never submits price_cents: 0 under Paid billing.
    if (billingMode === 'paid') {
      const cents = parseEtbToCents(price);
      if (cents === null || cents <= 0) {
        next.price = trans({message: 'Enter an amount greater than ETB 0.'});
      }
    }
    setErrors(next);
    if (Object.keys(next).length) {
      document.getElementById(next.title ? 'course-title' : billingMode ? 'course-price' : 'course-billing')?.focus();
      return;
    }
    createInFlight.current = true;
    setCreating(true); setError(undefined);
    try {
      const response = await apiClient.post('/api/v1/items', {
        title: title.trim(),
        description: descriptionText ? description.trim() : null,
        learning_outcomes: outcomes.map(item => item.text.trim()).filter(Boolean),
        cover_file_entry_id: coverFileId,
        price_cents: isFree ? 0 : Math.round(Number(price) * 100),
        currency: 'etb',
        type: 'course',
      });
      const created = response.data?.data as CreatedProduct | undefined;
      if (!created || !Number.isSafeInteger(created.id) || created.id <= 0) {
        // A malformed 2xx response is not proof that the POST did not commit.
        throw new Error('Course creation response missing a product ID');
      }
      navigate(`/dashboard/items/${created.id}/course`, {replace: true});
    } catch (reason) {
      // Only an actual HTTP rejection confirms that a create POST failed.
      // Network errors and malformed success payloads require reconciliation.
      const requestUncertain = isUncertainMutationOutcome(reason);
      if (requestUncertain) uncertainRequest.current = true;
      setCreationUncertain(requestUncertain);
      setError(
        requestUncertain
          ? trans({message: 'We could not confirm whether the course was created. Check My Items before trying again.'})
          : isAxiosError<{message?: string}>(reason)
            ? reason.response?.data?.message || trans({message: 'Unable to create the course. Please try again.'})
            : trans({message: 'Unable to create the course. Please try again.'}),
      );
    } finally {
      createInFlight.current = false;
      setCreating(false);
    }
  };
  const previewPrice = isFree
    ? trans({message: 'Free'})
    : `ETB ${(Number(price) || 0).toFixed(2)}`;
  // The settings panel mounts CroppedCover, whose upload hook reads the
  // FileUploadContext — same provider wrap as the builder and the
  // digital-product form, or opening the section throws during render.
  return <FileUploadProvider><DashboardLayout.MainSection>
    <DashboardLayout.SectionHeader className="max-sm:h-14 max-sm:flex-nowrap max-sm:gap-1.5 max-sm:px-2 max-sm:py-0">
      <DashboardLayout.SidebarToggle />
      <h1 className="sr-only"><Trans message="Create course" /></h1>
      <Breadcrumb.Root className="me-auto w-auto min-w-0 text-xl max-sm:flex-1 max-sm:overflow-hidden max-sm:text-sm">
        <Breadcrumb.Item className="max-sm:hidden">
          <Breadcrumb.Link to="/dashboard/items">
            <Trans message="All products" />
          </Breadcrumb.Link>
        </Breadcrumb.Item>
        <Breadcrumb.Separator className="max-sm:hidden" />
        <Breadcrumb.Item className="max-sm:min-w-0">
          <Breadcrumb.Page className="font-semibold max-sm:block max-sm:min-w-0 max-sm:truncate">
            <Trans message="Create course" />
          </Breadcrumb.Page>
        </Breadcrumb.Item>
      </Breadcrumb.Root>
      <div className="ms-auto flex shrink-0 items-center gap-2 max-sm:ms-0 max-sm:gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-sm:size-11 max-sm:p-0"
          aria-label={trans({message: 'Preview'})}
          onClick={() => setPreviewOpen(true)}
        >
          <EyeIcon aria-hidden="true" />
          <span className="max-sm:sr-only"><Trans message="Preview" /></span>
        </Button>
        <Button
          size="sm"
          className="max-sm:min-h-11 max-sm:min-w-11 max-sm:max-w-24"
          type="submit"
          form="course-create-form"
          aria-label={
            creating
              ? trans({message: 'Creating...'})
              : trans({message: 'Create course'})
          }
          aria-busy={creating}
          disabled={creating || creationUncertain}
        >
          {creating ? (
            <>
              <Spinner data-icon="inline-start" />
              <span className="max-sm:sr-only"><Trans message="Creating..." /></span>
            </>
          ) : (
            <>
              <GraduationCapIcon className="max-sm:hidden" data-icon="inline-start" aria-hidden="true" />
              <span className="max-sm:hidden"><Trans message="Create course" /></span>
              <span className="truncate sm:hidden"><Trans message="Create" /></span>
            </>
          )}
        </Button>
      </div>
    </DashboardLayout.SectionHeader>
    <DashboardLayout.SectionContent>
      <form id="course-create-form" onSubmit={createCourse} className="mx-auto w-full min-w-0 max-w-6xl">
        {error && (
          <Alert.Root variant="destructive" fillStyle="subtleFill" className="mb-4">
            <TriangleAlertIcon aria-hidden="true" />
            <Alert.Description>
              {error}
              {creationUncertain && (
                <Link to="/dashboard/items" className="mt-1 block w-fit font-medium">
                  <Trans message="Check My Items" />
                </Link>
              )}
            </Alert.Description>
          </Alert.Root>
        )}
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-5">
          <CreateCoursePanel
            title="Course details"
            hasError={!!(errors.title || errors.price)}
          >
            <ProductFormField
              label="Course title"
              error={errors.title}
              htmlFor="course-title"
              required
            >
              <Input
                id="course-title"
                aria-invalid={!!errors.title}
                aria-errormessage={errors.title ? 'course-title-error' : undefined}
                value={title}
                maxLength={160}
                onChange={event => {
                  setTitle(event.target.value);
                  setErrors(current => ({...current, title: undefined}));
                }}
                placeholder={trans({message: 'e.g. Product Design Foundations'})}
              />
            </ProductFormField>
            <CourseSettingsCoverField
              compact
              value={coverUrl}
              onChange={(url, fileId) => {
                setCoverUrl(url);
                setCoverFileId(fileId);
              }}
            />
            <div id="course-billing" className="flex flex-col gap-2" tabIndex={-1}>
              <p className="text-sm font-medium leading-5">
                <Trans message="Free or paid?" />
                <span aria-hidden="true" className="text-destructive">
                  {' '}*
                </span>
              </p>
              <BillingModePicker
                compact
                value={billingMode}
                onValueChange={mode => {
                  if (!mode) return;
                  setBillingMode(mode);
                  setPrice(current => priceForBillingMode(current, mode));
                  setErrors(current => ({...current, price: undefined}));
                }}
              />
              {errors.price && !billingMode && (
                <p role="alert" className="text-sm text-destructive">
                  {errors.price}
                </p>
              )}
            </div>
            {billingMode === 'paid' && (
              <ProductFormField label="Price (ETB)" error={errors.price} htmlFor="course-price" required>
                <InputGroup>
                  <InputGroupAddon align="inline-start">
                    <InputGroupText>ETB</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    id="course-price"
                    aria-invalid={!!errors.price}
                    aria-errormessage={errors.price ? 'course-price-error' : undefined}
                    type="number"
                    min="0"
                    step="0.01"
                    value={price}
                    onChange={event => {
                      setPrice(event.target.value);
                      setErrors(current => ({...current, price: undefined}));
                    }}
                    placeholder="0.00"
                  />
                </InputGroup>
              </ProductFormField>
            )}
          </CreateCoursePanel>
          <CreateCoursePanel title="About Course" optional>
            <CourseSettingsDescriptionField
              compact
              inputId="course-create"
              value={description}
              onChange={setDescription}
            />
            <CourseSettingsOutcomesField
              compact
              outcomes={outcomes}
              onChange={setOutcomes}
            />
          </CreateCoursePanel>
        </div>
        <ProductPreviewDialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <ProductFormCustomerPreview
            title={title}
            emptyTitle="Your course title"
            price={previewPrice}
            productType="course"
            coverUrl={coverUrl || undefined}
            description={description || undefined}
            hideHeading
            imageFallback={
              <div className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
                <GraduationCapIcon className="size-8" aria-hidden="true" />
                <span className="text-xs">
                  <Trans message="Add a cover image" />
                </span>
              </div>
            }
          />
        </ProductPreviewDialog>
      </form>
    </DashboardLayout.SectionContent>
  </DashboardLayout.MainSection></FileUploadProvider>;
}

function CreateCoursePanel({
  title,
  optional = false,
  hasError = false,
  children,
}: {
  title: string;
  optional?: boolean;
  hasError?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'flex min-w-0 flex-col gap-4 rounded-card-sm border border-border bg-card p-4 sm:p-5',
        hasError && 'border-destructive/40',
      )}
    >
      <header className="flex flex-wrap items-baseline gap-x-2">
        <h2 className="text-base font-semibold leading-6 text-foreground">
          <Trans message={title} />
        </h2>
        {optional && (
          <span className="text-xs text-muted-foreground"><Trans message="Optional" /></span>
        )}
      </header>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  );
}
