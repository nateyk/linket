import {apiClient} from '@common/http/query-client';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {FileUploadProvider, useFileUploadStore} from '@common/uploads/uploader/file-upload-provider';
import {Alert} from '@shadcn/alert/alert';
import {AlertDialog} from '@shadcn/alert-dialog/alert-dialog';
import {Breadcrumb} from '@shadcn/breadcrumb/breadcrumb';
import {Button} from '@shadcn/button/button';
import {Input} from '@shadcn/forms/input/input';
import {Select} from '@shadcn/forms/select/select';
import {Spinner} from '@shadcn/spinner/spinner';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {Tabs} from '@shadcn/tabs/tabs';
import {message} from '@ui/i18n/message';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {toast} from '@ui/toast/toast';
import {
  CircleAlertIcon,
  EyeIcon,
  ContactRoundIcon,
  CircleHelpIcon,
  ImagesIcon,
  LayersIcon,
  MessageSquareQuoteIcon,
  PenLineIcon,
  SaveIcon,
  SendIcon,
  Trash2Icon,
} from 'lucide-react';
import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {Link, useBlocker, useNavigate, useParams} from 'react-router';
import {isUncertainMutationOutcome} from '@app/dashboard/digital-products/request-outcome';
import {parseServiceErrors, serviceSaveErrorMessage} from './service-save-error';
import {
  emptyServiceForm,
  fromServiceResource,
  serviceFormClientErrors,
  toServicePayload,
  type CreatorServiceResource,
  type ServiceFormState,
  type ServiceFormPackage,
} from './service-form-state';
import {ServiceContactChannelsField} from './service-form/service-contact-channels-field';
import {ServiceDescriptionEditor} from './service-form/service-description-editor';
import {ServiceFaqsField} from './service-form/service-faqs-field';
import {ServiceBuyerQuestionsField} from './service-form/service-buyer-questions-field';
import {ServiceFormField} from './service-form/service-form-field';
import {ServiceFormSection, type ServiceFormSectionId} from './service-form/service-form-section';
import {ServiceGalleryField} from './service-form/service-gallery-field';
import {ServicePackagesField} from './service-form/service-packages-field';
import {ProductPreviewDialog} from '../digital-products/product-preview-dialog';
import {StorefrontServicePreview} from '../preview/storefront-preview';

type StoreOption = {id: number; name: string};

type StoresResponse = {data?: StoreOption[]};

type CategoryOption = {
  id: number;
  name: string;
  subcategories: {id: number; name: string}[];
};

type CategoriesResponse = {data?: CategoryOption[]};

type ServiceTabId = 'details' | 'packages';

function tabForSection(section: ServiceFormSectionId): ServiceTabId {
  if (section === 'basics' || section === 'media') return 'details';
  return 'packages';
}

function sectionForField(field: string): ServiceFormSectionId | null {
  if (field.startsWith('packages')) return 'packages';
  if (field.startsWith('faqs')) return 'faq';
  if (field.startsWith('buyer_questions')) return 'buyer-questions';
  if (field.startsWith('contact_channels')) return 'contact';
  if (
    field.startsWith('gallery') ||
    field === 'cover_file_entry_id' ||
    field === 'video_url' ||
    field === 'live_demo_url'
  ) {
    return 'media';
  }
  if (
    field === 'store_id' ||
    [
      'title',
      'short_description',
      'description',
      'category',
      'service_category_id',
      'service_subcategory_id',
      'skills',
    ].includes(field)
  ) {
    return 'basics';
  }

  return null;
}

export function Component() {
  const {serviceId} = useParams();
  return (
    <FileUploadProvider>
      <ServiceFormPage key={serviceId ?? 'new'} />
    </FileUploadProvider>
  );
}

function ServiceFormPage() {
  const {serviceId} = useParams();
  const navigate = useNavigate();
  const {trans} = useTrans();
  const isEditing = !!serviceId;
  const hasPendingUploads = useFileUploadStore(state => state.activeUploadsCount > 0);

  const [form, setForm] = useState<ServiceFormState>(() =>
    emptyServiceForm(),
  );
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryStatus, setCategoryStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [categoryRetry, setCategoryRetry] = useState(0);
  const loadController = useRef<AbortController | null>(null);
  const dirtyRef = useRef(false);
  const blocker = useBlocker(() => dirtyRef.current);
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const mutationUncertain = useRef(false);
  const [creationUncertain, setCreationUncertain] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<ServiceTabId>('details');
  const contentScrollerRef = useRef<HTMLDivElement>(null);
  const pendingErrorFocusRef = useRef<string | null>(null);
  const packageDraftCacheRef = useRef<Record<string, ServiceFormPackage>>({});
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const load = useCallback(async () => {
    loadController.current?.abort();
    const controller = new AbortController();
    loadController.current = controller;
    const {signal} = controller;
    setLoading(true);
    setLoadFailed(false);
    setError(undefined);

    try {
      // Storefront and service requests are independent. The optional category
      // list must never prevent opening an existing service or new editor.
      const [storesResponse, serviceResponse] = await Promise.all([
        apiClient.get('/api/v1/stores?per_page=100&fields_preset=editor-picker', {signal}),
        serviceId
          ? apiClient.get(`/api/v1/services/${serviceId}`, {signal})
          : Promise.resolve(null),
      ]);
      if (signal.aborted) return;
      const storeOptions = (storesResponse.data as StoresResponse)?.data;
      if (!Array.isArray(storeOptions)) throw new Error(trans({message: 'Unable to load storefronts.'}));
      setStores(storeOptions);
      if (serviceId) {
        const service = (serviceResponse?.data as {data?: CreatorServiceResource})?.data;
        if (!service || String(service.id) !== serviceId) {
          throw new Error(trans({message: 'Unable to load this service.'}));
        }
        setForm(fromServiceResource(service));
        dirtyRef.current = false;
      } else {
        // The new form is usable before this optional-to-typing request settles.
        // Choose a real storefront without reinitializing any typed/upload-free draft.
        setForm(current => ({
          ...current,
          store_id: storeOptions.some(store => String(store.id) === current.store_id)
            ? current.store_id
            : String(storeOptions[0]?.id ?? ''),
        }));
      }
    } catch (reason) {
      if (signal.aborted) return;
      setLoadFailed(true);
      setError(reason instanceof Error ? reason.message : trans({message: 'Unable to load this service.'}));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [serviceId, trans]);

  useEffect(() => {
    void load();
    return () => loadController.current?.abort();
  }, [load]);

  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    setCategoryStatus('loading');
    void apiClient.get('/api/v1/public/service-categories', {signal})
      .then(response => {
        if (signal.aborted) return;
        const options = (response.data as CategoriesResponse)?.data;
        if (!Array.isArray(options) || options.some(item => !Array.isArray(item.subcategories))) {
          throw new Error('Invalid service categories response');
        }
        setCategories(options);
        setCategoryStatus('ready');
      })
      .catch(() => {
        if (!signal.aborted) setCategoryStatus('error');
      });
    return () => controller.abort();
  }, [categoryRetry]);

  const update = <Key extends keyof ServiceFormState>(
    key: Key,
    value: ServiceFormState[Key],
  ) => {
    dirtyRef.current = true;
    setForm(current => ({...current, [key]: value}));
    setFieldErrors(current => {
      const next = {...current};
      const keyPrefix = `${String(key)}.`;
      for (const field of Object.keys(next)) {
        if (field === key || field.startsWith(keyPrefix)) {
          delete next[field];
        }
      }
      return next;
    });
  };

  const namedPackages = useMemo(
    () => form.packages.filter(item => item.name.trim()),
    [form.packages],
  );

  const selectedCategory = categories.find(
    category => category.id === form.service_category_id,
  );
  const selectedSubcategory = selectedCategory?.subcategories.find(
    subcategory => subcategory.id === form.service_subcategory_id,
  );

  const requiredSections = useMemo(
    () => ({
      basics: !!form.title.trim(),
      media: !!form.cover_url,
      packages: namedPackages.length > 0,
    }),
    [form.title, form.short_description, form.cover_url, namedPackages],
  );

  const changeTab = useCallback((tab: ServiceTabId) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    if (contentScrollerRef.current) contentScrollerRef.current.scrollTop = 0;
  }, [activeTab]);

  useLayoutEffect(() => {
    const pendingErrorField = pendingErrorFocusRef.current;
    if (!pendingErrorField) return;
    const section = sectionForField(pendingErrorField);
    const targetTab = section ? tabForSection(section) : null;

    if (!targetTab || targetTab === activeTab) {
      pendingErrorFocusRef.current = null;
      requestAnimationFrame(() => {
        document.getElementById(pendingErrorField)?.focus();
      });
    }
  }, [activeTab, fieldErrors]);

  const sectionError = (id: ServiceFormSectionId) =>
    Object.keys(fieldErrors).some(
      field => sectionForField(field) === id,
    );

  const focusFirstError = (errors: Record<string, string>) => {
    const firstField = Object.keys(errors)[0];
    if (!firstField) return;

    pendingErrorFocusRef.current = firstField;
    const section = sectionForField(firstField);
    if (!section) {
      requestAnimationFrame(() => {
        pendingErrorFocusRef.current = null;
        document.getElementById(firstField)?.focus();
      });
      return;
    }

    const targetTab = tabForSection(section);
    setActiveTab(targetTab);
  };

  const storefrontsReady = !loading && !loadFailed && stores.length > 0;

  const save = useCallback(
    async (statusOverride?: 'draft' | 'published') => {
      // Keyboard shortcuts can fire while a save is in flight. Never create a
      // second service merely because the first response is still pending.
      if (!storefrontsReady || savingRef.current || mutationUncertain.current || hasPendingUploads) return;
      if (statusOverride === 'published' && !form.title.trim()) {
        const errors = {title: trans({message: 'A title is required.'})};
        setFieldErrors(errors);
        focusFirstError(errors);
        return;
      }

      const clientErrors = serviceFormClientErrors(form);
      if (Object.keys(clientErrors).length) {
        setError(undefined);
        setFieldErrors(clientErrors);
        focusFirstError(clientErrors);
        return;
      }

      savingRef.current = true;
      setSaving(true);
      setError(undefined);
      setFieldErrors({});

      const status = statusOverride ?? form.status;
      const payload = toServicePayload({...form, status});

      try {
        if (isEditing) {
          const response = await apiClient.put(
            `/api/v1/services/${serviceId}`,
            payload,
          );
          const savedService = (response.data as {data?: CreatorServiceResource})?.data;
          if (!savedService || String(savedService.id) !== serviceId) {
            throw new Error('Service save response missing the requested record');
          }
          const persisted = fromServiceResource(savedService);
          // Interactive controls are inert during Save, but asynchronous
          // upload completions can still update media. Reconcile only fields
          // unchanged since the request instead of discarding newer values.
          setForm(current => {
            if (current === form) {
              dirtyRef.current = false;
              return persisted;
            }
            const changes = Object.fromEntries(
              (Object.keys(current) as (keyof ServiceFormState)[])
                .filter(key => current[key] !== form[key])
                .map(key => [key, current[key]]),
            );
            dirtyRef.current = Object.keys(changes).length > 0;
            return {...persisted, ...changes};
          });
        } else {
          const response = await apiClient.post('/api/v1/services', payload);
          const created = (response.data as {data?: CreatorServiceResource})?.data;
          if (!created || !Number.isSafeInteger(created.id) || created.id <= 0) {
            // 2xx without a usable record ID is not proof that creation failed.
            throw new Error('Service create response missing an ID');
          }
        }

        setAnnouncement(
          status === 'published'
            ? trans({message: 'Service published'})
            : trans({message: 'Service saved'}),
        );
        toast.positive(
          status === 'published'
            ? message('Service published')
            : message('Service saved'),
        );

        if (!isEditing) {
          dirtyRef.current = false;
          navigate('/dashboard/services');
        }
      } catch (reason) {
        if (!isEditing && isUncertainMutationOutcome(reason)) {
          // A network timeout or 5xx can occur after a successful insert.
          // Do not invite a second POST until the creator checks My Services.
          mutationUncertain.current = true;
          setCreationUncertain(true);
          setAnnouncement(trans({message: 'Service creation outcome unconfirmed'}));
          setError(undefined);
          setFieldErrors({});
          return;
        }
        const parsed = parseServiceErrors(reason);
        setError(serviceSaveErrorMessage(reason));
        setFieldErrors(parsed.fieldErrors);
        focusFirstError(parsed.fieldErrors);
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [form, isEditing, serviceId, trans, hasPendingUploads, storefrontsReady],
  );

  // Cmd/Ctrl+S saves the draft from anywhere on the page, matching the
  // product editor; Alt+Arrow moves between sections without leaving the keys.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 's') {
        event.preventDefault();
        void save('draft');
        return;
      }

      if (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        // Let editable controls and selects retain their native Alt shortcuts.
        if (event.target instanceof HTMLElement
          && event.target.closest('input, textarea, select, [contenteditable], [role="combobox"]')) {
          return;
        }
        event.preventDefault();
        changeTab(activeTab === 'details' ? 'packages' : 'details');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [save, changeTab, activeTab]);

  const remove = async () => {
    if (!serviceId) return;
    setDeleting(true);
    setError(undefined);

    try {
      await apiClient.delete(`/api/v1/services/${serviceId}`);
      toast.positive(message('Service deleted'));
      dirtyRef.current = false;
      navigate('/dashboard/services');
    } catch (reason) {
      setError(serviceSaveErrorMessage(reason));
    } finally {
      setDeleting(false);
    }
  };

  const renderHeader = (children: React.ReactNode) => (
    <DashboardLayout.SectionHeader className="max-lg:h-auto max-lg:flex-wrap max-lg:py-2 max-sm:h-14 max-sm:flex-nowrap max-sm:py-0">
      <DashboardLayout.SidebarToggle />
      <h1 className="sr-only">
        {isEditing ? <Trans message="Edit service" /> : <Trans message="Create a service" />}
      </h1>
      <Breadcrumb.Root className="me-auto w-auto min-w-0">
        <Breadcrumb.Item className="max-sm:hidden">
          <Breadcrumb.Link to="/dashboard/services">
            <Trans message="My Services" />
          </Breadcrumb.Link>
        </Breadcrumb.Item>
        <Breadcrumb.Separator className="max-sm:hidden" />
        <Breadcrumb.Item className="max-sm:min-w-0">
          <Breadcrumb.Page className="font-semibold max-sm:block max-sm:min-w-0 max-sm:truncate">
            {isEditing ? <Trans message="Edit service" /> : <Trans message="Create a service" />}
          </Breadcrumb.Page>
        </Breadcrumb.Item>
      </Breadcrumb.Root>
      {children}
    </DashboardLayout.SectionHeader>
  );

  const renderActions = () => (
    <div className="ms-auto flex max-w-full shrink-0 items-center gap-2 max-sm:ms-0 max-sm:gap-1.5">
      <Button
        variant="outline"
        size="sm"
        className="max-lg:size-11 max-lg:px-0"
        aria-label={trans({message: 'Preview'})}
        title={trans({message: 'Preview'})}
        disabled={!storefrontsReady}
        onClick={() => setPreviewOpen(true)}
      >
        <EyeIcon className="size-4" />
        <span className="max-lg:hidden">
          <Trans message="Preview" />
        </span>
      </Button>
      {isEditing && (
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive max-lg:size-11 max-lg:px-0"
          disabled={saving || deleting}
          aria-label={trans({message: 'Delete'})}
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2Icon className="size-4" />
          <span className="max-lg:hidden">
            <Trans message="Delete" />
          </span>
        </Button>
      )}
      <Button
        variant="outline"
        size="sm"
        className="max-lg:size-11 max-lg:px-0"
        disabled={!storefrontsReady || saving || creationUncertain || hasPendingUploads}
        aria-label={trans({message: 'Save draft'})}
        title={trans({message: 'Save draft'})}
        onClick={() => void save('draft')}
      >
        <SaveIcon className="size-4" />
        <span className="max-lg:hidden">
          <Trans message="Save draft" />
        </span>
      </Button>
      <Button
        size="sm"
        className="max-lg:size-11 max-lg:px-0"
        disabled={!storefrontsReady || saving || creationUncertain || hasPendingUploads}
        aria-label={trans({message: form.status === 'published' ? 'Save changes' : 'Publish service'})}
        title={trans({message: form.status === 'published' ? 'Save changes' : 'Publish service'})}
        onClick={() => void save('published')}
      >
        {saving ? (
          <Spinner className="size-4" />
        ) : (
          <SendIcon className="size-4" />
        )}
        <span className="max-lg:hidden">
          {form.status === 'published' ? (
            <Trans message="Save changes" />
          ) : (
            <Trans message="Publish service" />
          )}
        </span>
      </Button>
    </div>
  );

  if (isEditing && loading) {
    return (
      <DashboardLayout.MainSection>
        {renderHeader(null)}
        <DashboardLayout.SectionContent className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
          <div className="shrink-0 border-b border-border px-2 sm:px-4">
            <div className="flex min-h-11 items-center gap-4 px-2">
              <Skeleton className="h-4 w-28 rounded-input" />
              <Skeleton className="h-4 w-36 rounded-input" />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-(--section-spacing)" role="status" aria-busy="true">
            <span className="sr-only"><Trans message="Loading service editor" /></span>
            <div className="mx-auto w-full max-w-6xl py-3 sm:py-4">
              <div
                aria-hidden="true"
                className="grid min-w-0 items-start gap-3.5 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,1fr)] lg:gap-5"
              >
                <div className="flex flex-col gap-3.5 rounded-card bg-card p-4 ring-1 ring-foreground/10">
                  <Skeleton className="h-5 w-32 rounded-input" />
                  <Skeleton className="h-9 w-full rounded-input" />
                  <Skeleton className="h-9 w-full rounded-input" />
                  <Skeleton className="h-32 w-full rounded-input" />
                </div>
                <div className="flex flex-col gap-3.5 rounded-card bg-card p-4 ring-1 ring-foreground/10">
                  <Skeleton className="h-5 w-32 rounded-input" />
                  <Skeleton className="aspect-video w-full rounded-input" />
                  <Skeleton className="h-9 w-full rounded-input" />
                </div>
              </div>
            </div>
          </div>
        </DashboardLayout.SectionContent>
      </DashboardLayout.MainSection>
    );
  }

  const storefrontAlert = loadFailed ? (
    <Alert.Root variant="destructive" fillStyle="subtleFill" role="alert">
      <CircleAlertIcon />
      <Alert.Title>
        <Trans message="Unable to load service" />
      </Alert.Title>
      <Alert.Description>{error}</Alert.Description>
      <Alert.Action>
        <Button size="sm" onClick={() => void load()}>
          <Trans message="Try again" />
        </Button>
      </Alert.Action>
    </Alert.Root>
  ) : !loading && !stores.length ? (
    <Alert.Root>
      <CircleAlertIcon />
      <Alert.Title>
        <Trans message="Create a storefront first" />
      </Alert.Title>
      <Alert.Description>
        <Trans message="Services are published on a storefront. Create one before adding your first service." />
      </Alert.Description>
      <Alert.Action>
        <Button
          size="sm"
          nativeButton={false}
          render={<Link to="/dashboard/stores" />}
        >
          <Trans message="Go to My Store" />
        </Button>
      </Alert.Action>
    </Alert.Root>
  ) : null;

  // Existing records must still hydrate before edits are allowed. A new
  // draft can be typed while the store list loads or recovers; upload and
  // save actions stay gated until an authorized storefront is available.
  if (isEditing && storefrontAlert) {
    return (
      <DashboardLayout.MainSection>
        {renderHeader(null)}
        <DashboardLayout.SectionContent className="overflow-y-auto">
          <div className="w-full max-w-3xl py-8">
            {storefrontAlert}
          </div>
        </DashboardLayout.SectionContent>
      </DashboardLayout.MainSection>
    );
  }

  return (
    <DashboardLayout.MainSection>
      {renderHeader(renderActions())}

      <DashboardLayout.SectionContent className="flex min-h-0 flex-1 flex-col overflow-hidden p-0">
        <Tabs.Root
          value={activeTab}
          onValueChange={value => changeTab(value as ServiceTabId)}
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-0"
        >
          <div className="shrink-0 border-b border-border px-2 sm:px-4">
            <Tabs.List variant="line" className="min-h-11 w-full max-w-lg justify-start">
              <Tabs.Tab value="details" className="min-w-0 max-sm:px-2 max-sm:text-xs">
                <Trans message="Details & media" />
              </Tabs.Tab>
              <Tabs.Tab value="packages" className="min-w-0 max-sm:px-2 max-sm:text-xs">
                <Trans message="Packages & settings" />
              </Tabs.Tab>
            </Tabs.List>
          </div>
          <div
            ref={contentScrollerRef}
            className="min-h-0 flex-1 overflow-y-auto px-(--section-spacing) [overflow-anchor:none]"
          >
            <div className="mx-auto w-full max-w-6xl py-3 sm:py-4">
              {!isEditing && storefrontAlert && <div className="mb-4">{storefrontAlert}</div>}
              {creationUncertain && (
                <Alert.Root role="alert" variant="warning" fillStyle="subtleFill" className="mb-4">
                  <CircleAlertIcon />
                  <Alert.Description className="flex flex-col items-start gap-2">
                    <Trans message="We could not confirm whether the service was created. Check My Services before creating it again." />
                    <Button
                      size="sm"
                      variant="outline"
                      nativeButton={false}
                      render={<Link to="/dashboard/services" />}
                    >
                      <Trans message="Check My Services" />
                    </Button>
                  </Alert.Description>
                </Alert.Root>
              )}
              {error && !loadFailed && (
                <Alert.Root variant="destructive" fillStyle="subtleFill" className="mb-4">
                  <CircleAlertIcon />
                  <Alert.Description>{error}</Alert.Description>
                </Alert.Root>
              )}

              <Tabs.Panel value="details" keepMounted className="min-w-0 p-0" inert={saving || deleting} aria-busy={saving}>
                <div className="grid min-w-0 items-start gap-3.5 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,1fr)] lg:gap-5">
                  <div className="flex min-w-0 flex-col gap-3.5">
                    <ServiceFormSection
                      id="basics"
                      icon={PenLineIcon}
                      title={trans({message: 'Basics'})}
                      description={trans({
                        message: 'Name the offer and describe it in one clear line.',
                      })}
                      isComplete={requiredSections.basics}
                      hasError={sectionError('basics')}
                    >
                  <div className="flex flex-col gap-4">
                    <ServiceFormField
                      name="store_id"
                      label={trans({message: 'Storefront'})}
                      error={fieldErrors.store_id}
                    >
                      <Select.Root
                        value={form.store_id}
                        onValueChange={value =>
                          update('store_id', String(value))
                        }
                      >
                        <Select.Trigger id="store_id" className="w-full" disabled={!storefrontsReady}>
                          <Select.Value>
                            {stores.find(
                              store => String(store.id) === form.store_id,
                            )?.name ?? trans({message: 'Select a storefront'})}
                          </Select.Value>
                        </Select.Trigger>
                        <Select.Content>
                          {stores.map(store => (
                            <Select.Item
                              key={store.id}
                              value={String(store.id)}
                            >
                              {store.name}
                            </Select.Item>
                          ))}
                        </Select.Content>
                      </Select.Root>
                    </ServiceFormField>
                    {loading && <p role="status" className="text-sm text-muted-foreground"><Trans message="Loading storefronts..." /></p>}

                    <ServiceFormField
                      name="title"
                      label={trans({message: 'Title'})}
                      required
                      error={fieldErrors.title}
                    >
                      <Input
                        id="title"
                        value={form.title}
                        maxLength={160}
                        onChange={event =>
                          update('title', event.target.value)
                        }
                        placeholder={trans({message: 'Logo design'})}
                        aria-invalid={!!fieldErrors.title}
                      />
                    </ServiceFormField>

                    <ServiceFormField
                      name="short_description"
                      label={trans({message: 'Short description'})}
                      error={fieldErrors.short_description}
                    >
                      <Input
                        id="short_description"
                        value={form.short_description}
                        maxLength={240}
                        onChange={event =>
                          update('short_description', event.target.value)
                        }
                        placeholder={trans({
                          message:
                            'A custom logo and identity built for your brand.',
                        })}
                        aria-invalid={!!fieldErrors.short_description}
                      />
                    </ServiceFormField>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <ServiceFormField
                        name="service_category_id"
                        label={trans({message: 'Category'})}
                        error={
                          fieldErrors.service_category_id ??
                          fieldErrors.category
                        }
                      >
                        <Select.Root
                          value={
                            form.service_category_id
                              ? String(form.service_category_id)
                              : null
                          }
                          onValueChange={value => {
                            const category = categories.find(
                              item => String(item.id) === value,
                            );
                            update(
                              'service_category_id',
                              category?.id ?? null,
                            );
                            update('category', category?.name ?? '');
                            update('service_subcategory_id', null);
                          }}
                        >
                          <Select.Trigger
                            id="service_category_id"
                            className="w-full"
                            disabled={categoryStatus !== 'ready'}
                          >
                            <Select.Value
                              placeholder={
                                <Trans message="Select a category" />
                              }
                            >
                              {selectedCategory?.name ?? (form.category || undefined)}
                            </Select.Value>
                          </Select.Trigger>
                          <Select.Content>
                            {categories.map(category => (
                              <Select.Item
                                key={category.id}
                                value={String(category.id)}
                              >
                                {category.name}
                              </Select.Item>
                            ))}
                          </Select.Content>
                        </Select.Root>
                      </ServiceFormField>

                      <ServiceFormField
                        name="service_subcategory_id"
                        label={trans({message: 'Subcategory'})}
                        error={fieldErrors.service_subcategory_id}
                      >
                        <Select.Root
                          value={
                            form.service_subcategory_id
                              ? String(form.service_subcategory_id)
                              : null
                          }
                          onValueChange={value =>
                            update(
                              'service_subcategory_id',
                              value ? Number(value) : null,
                            )
                          }
                        >
                          <Select.Trigger
                            id="service_subcategory_id"
                            className="w-full"
                            disabled={categoryStatus !== 'ready' || !selectedCategory}
                          >
                            <Select.Value
                              placeholder={
                                <Trans message="Select a subcategory" />
                              }
                            >
                              {selectedSubcategory?.name}
                            </Select.Value>
                          </Select.Trigger>
                          <Select.Content>
                            {selectedCategory?.subcategories.map(
                              subcategory => (
                                <Select.Item
                                  key={subcategory.id}
                                  value={String(subcategory.id)}
                                >
                                  {subcategory.name}
                                </Select.Item>
                              ),
                            )}
                          </Select.Content>
                        </Select.Root>
                      </ServiceFormField>
                    </div>

                    {categoryStatus === 'error' && (
                      <Alert.Root variant="warning" fillStyle="subtleFill">
                        <CircleAlertIcon />
                        <Alert.Description className="flex items-center justify-between gap-2">
                          <Trans message="Categories could not load. Other fields are still available." />
                          <Button type="button" variant="outline" size="sm" onClick={() => setCategoryRetry(current => current + 1)}>
                            <Trans message="Retry categories" />
                          </Button>
                        </Alert.Description>
                      </Alert.Root>
                    )}

                    <ServiceFormField
                      name="skills"
                      label={trans({message: 'Skills'})}
                      error={fieldErrors.skills}
                    >
                      <Input
                        id="skills"
                        value={form.skills}
                        onChange={event =>
                          update('skills', event.target.value)
                        }
                        placeholder={trans({
                          message: 'Logo, Branding',
                        })}
                        aria-invalid={!!fieldErrors.skills}
                      />
                    </ServiceFormField>

                    <ServiceFormField
                      name="description"
                      label={trans({message: 'Description'})}
                      error={fieldErrors.description}
                    >
                      <ServiceDescriptionEditor
                        value={form.description}
                        onChange={value => update('description', value)}
                        label={trans({message: 'Description'})}
                        invalid={!!fieldErrors.description}
                      />
                    </ServiceFormField>
                  </div>
                </ServiceFormSection>
                  </div>
                  <div className="flex min-w-0 flex-col gap-3.5 lg:sticky lg:top-4">
                <ServiceFormSection
                  id="media"
                  icon={ImagesIcon}
                  title={trans({message: 'Media and links'})}
                  description={trans({
                    message: 'Show examples that help customers understand your work.',
                  })}
                  isComplete={requiredSections.media}
                  optional
                  hasError={sectionError('media')}
                >
                  <div className="flex flex-col gap-5" inert={!storefrontsReady}>
                    <ServiceGalleryField
                      coverUrl={form.cover_url}
                      gallery={form.gallery}
                      coverError={fieldErrors.cover_file_entry_id}
                      galleryError={fieldErrors.gallery}
                      onCoverChange={(url, entryId) => {
                        update('cover_url', url);
                        update('cover_file_entry_id', entryId);
                      }}
                      onGalleryChange={gallery => update('gallery', gallery)}
                    />

                    <div className="grid gap-4 sm:grid-cols-2">
                      <ServiceFormField
                        name="video_url"
                        label={trans({message: 'Video preview'})}
                        error={fieldErrors.video_url}
                      >
                        <Input
                          id="video_url"
                          value={form.video_url}
                          maxLength={500}
                          onChange={event =>
                            update('video_url', event.target.value)
                          }
                          placeholder="https://youtube.com/watch?v=…"
                          aria-invalid={!!fieldErrors.video_url}
                        />
                      </ServiceFormField>

                      <ServiceFormField
                        name="live_demo_url"
                        label={trans({message: 'Live demo'})}
                        error={fieldErrors.live_demo_url}
                      >
                        <Input
                          id="live_demo_url"
                          value={form.live_demo_url}
                          maxLength={500}
                          onChange={event =>
                            update('live_demo_url', event.target.value)
                          }
                          placeholder="https://example.com/work"
                          aria-invalid={!!fieldErrors.live_demo_url}
                        />
                      </ServiceFormField>
                    </div>
                  </div>
                </ServiceFormSection>
                  </div>
                </div>
              </Tabs.Panel>

              <Tabs.Panel value="packages" keepMounted className="min-w-0 p-0" inert={saving || deleting} aria-busy={saving}>
                <div className="grid min-w-0 items-start gap-3.5 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,1fr)] lg:gap-5">
                  <div className="flex min-w-0 flex-col gap-3.5">
                <ServiceFormSection
                  id="packages"
                  icon={LayersIcon}
                  title={trans({message: 'Packages'})}
                  description={trans({
                    message: 'Offer clear packages, or let customers request a quote.',
                  })}
                  isComplete={requiredSections.packages}
                  optional
                  count={namedPackages.length}
                  hasError={sectionError('packages')}
                >
                  <ServicePackagesField
                    packages={form.packages}
                    errors={fieldErrors}
                    draftCache={packageDraftCacheRef}
                    onChange={packages => update('packages', packages)}
                  />
                </ServiceFormSection>
                  </div>
                  <div className="flex min-w-0 flex-col gap-3.5 lg:sticky lg:top-4">
                  <ServiceFormSection
                  id="faq"
                  icon={CircleHelpIcon}
                  title={trans({message: 'FAQ'})}
                  description={trans({
                    message:
                      'Answer what you would otherwise answer by DM.',
                  })}
                  optional
                  collapsible
                  count={form.faqs.length}
                  hasError={sectionError('faq')}
                >
                  <ServiceFaqsField
                    faqs={form.faqs}
                    errors={fieldErrors}
                    onChange={faqs => update('faqs', faqs)}
                  />
                </ServiceFormSection>

                <ServiceFormSection
                  id="buyer-questions"
                  icon={MessageSquareQuoteIcon}
                  title={trans({message: 'Questions for buyers'})}
                  description={trans({message: 'Optional. Ask up to three short questions with each service inquiry.'})}
                  optional
                  collapsible
                  count={form.buyer_questions.length}
                  hasError={sectionError('buyer-questions')}
                >
                  <ServiceBuyerQuestionsField
                    questions={form.buyer_questions}
                    errors={fieldErrors}
                    onChange={questions => update('buyer_questions', questions)}
                  />
                </ServiceFormSection>

                <ServiceFormSection
                  id="contact"
                  icon={ContactRoundIcon}
                  title={trans({message: 'Contact buttons'})}
                  description={trans({
                    message:
                      'Let people reach you without sending a form.',
                  })}
                  optional
                  collapsible
                  count={form.contact_channels.length}
                  hasError={sectionError('contact')}
                >
                  <ServiceContactChannelsField
                    channels={form.contact_channels}
                    errors={fieldErrors}
                    onChange={channels =>
                      update('contact_channels', channels)
                    }
                  />
                  </ServiceFormSection>
                  <p className="px-1 text-xs leading-5 text-muted-foreground">
                    <Trans message="Customers request a quote and agree contracts directly with you. Linket never receives service payments." />
                  </p>
                  </div>
                </div>
              </Tabs.Panel>
            </div>
          </div>
        </Tabs.Root>
      </DashboardLayout.SectionContent>

      <AlertDialog.Root
        open={blocker.state === 'blocked'}
        onOpenChange={open => { if (!open && blocker.state === 'blocked') blocker.reset(); }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Backdrop />
          <AlertDialog.Content size="sm">
            <AlertDialog.Header>
              <AlertDialog.Title><Trans message="You have unsaved changes" /></AlertDialog.Title>
              <AlertDialog.Description>
                <Trans message="Stay here to save your changes, or discard them and leave." />
              </AlertDialog.Description>
            </AlertDialog.Header>
            <AlertDialog.Footer>
              <AlertDialog.Cancel><Trans message="Stay here" /></AlertDialog.Cancel>
              <AlertDialog.Action
                color="danger"
                onClick={() => {
                  dirtyRef.current = false;
                  blocker.proceed?.();
                }}
              ><Trans message="Discard changes" /></AlertDialog.Action>
            </AlertDialog.Footer>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>

      <span className="sr-only" role="status">
        {hasPendingUploads ? <Trans message="Uploading files. Wait before saving." /> : announcement}
      </span>

      <ProductPreviewDialog open={previewOpen} onOpenChange={setPreviewOpen}
        description={<Trans message="Preview only. Contact and inquiry actions are unavailable here." />}
      >
        <StorefrontServicePreview form={{...form, title: form.title.trim() || trans({message: 'Untitled service'})}} store={stores.find(store => String(store.id) === form.store_id)} />
      </ProductPreviewDialog>

      <AlertDialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialog.Portal>
          <AlertDialog.Backdrop />
          <AlertDialog.Content size="sm">
            <AlertDialog.Header>
              <AlertDialog.Media className="bg-destructive/10 text-destructive">
                <Trash2Icon />
              </AlertDialog.Media>
              <AlertDialog.Title>
                <Trans message="Delete this service?" />
              </AlertDialog.Title>
              <AlertDialog.Description>
                <Trans message="The service and its public page will be removed. Inquiries already received are kept." />
              </AlertDialog.Description>
            </AlertDialog.Header>
            <AlertDialog.Footer>
              <AlertDialog.Cancel disabled={deleting}>
                <Trans message="Cancel" />
              </AlertDialog.Cancel>
              <AlertDialog.Action
                color="danger"
                disabled={deleting}
                onClick={() => void remove()}
              >
                <Trans message="Delete service" />
              </AlertDialog.Action>
            </AlertDialog.Footer>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </DashboardLayout.MainSection>
  );
}