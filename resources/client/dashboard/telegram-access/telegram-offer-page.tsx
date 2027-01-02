import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage} from '@common/http/errors/parsed-api-error';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {FileUploadProvider, useFileUploadStore} from '@common/uploads/uploader/file-upload-provider';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Input} from '@shadcn/forms/input/input';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {Trans} from '@ui/i18n/trans';
import {ArrowLeftIcon, EyeIcon, SaveIcon, SendIcon} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {Link, useLocation, useNavigate, useParams} from 'react-router';
import {CreationCoverInput} from '../digital-products/creation-cover-input';
import {ProductFormField} from '../digital-products/product-form-field';
import {ProductPreviewDialog} from '../digital-products/product-preview-dialog';
import {parseEtbToCents} from '../digital-products/product-create-flow';
import {getProductPricePolicy, paidPriceError} from '../digital-products/product-price-policy';
import {isUncertainMutationOutcome} from '../digital-products/request-outcome';
import {StorefrontProductPreview} from '../preview/storefront-preview';
import {DeferredCreationRichTextEditor} from '../shared/deferred-creation-rich-text-editor';
import {TelegramChatSetup} from './telegram-chat-setup';

type OfferDraft = {
  title: string; description: string; price: string; coverUrl: string; coverId: number | null;
  chatRecordId: number | null; duration: number; storeIds: number[];
};
type Store = {id: number; name: string};
const emptyDraft: OfferDraft = {title: '', description: '', price: '', coverUrl: '', coverId: null, chatRecordId: null, duration: 30, storeIds: []};
const terms = [7, 30, 90, 365, 0];

export function Component() {
  if (!getBootstrapData()?.telegram_access_enabled) return (
    <DashboardLayout.MainSection>
      <DashboardLayout.SectionHeader><DashboardLayout.SidebarToggle /><DashboardLayout.SectionTitle render={<h1 />}><Trans message="Telegram access" /></DashboardLayout.SectionTitle></DashboardLayout.SectionHeader>
      <DashboardLayout.SectionContent><p role="status" className="p-4"><Trans message="Telegram access is not yet available." /></p><Button render={<Link to="/dashboard/items" />} variant="outline"><Trans message="Back to products" /></Button></DashboardLayout.SectionContent>
    </DashboardLayout.MainSection>
  );
  return <FileUploadProvider><OfferEditor /></FileUploadProvider>;
}

function OfferEditor() {
  const {productId} = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [draft, setDraft] = useState<OfferDraft>(emptyDraft);
  const [stores, setStores] = useState<Store[]>([]);
  const [storeFailed, setStoreFailed] = useState(false);
  const [storeRetry, setStoreRetry] = useState(0);
  const [loading, setLoading] = useState(!!productId);
  const [unavailable, setUnavailable] = useState(false);
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState('draft');
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState((location.state as {offerError?: string} | null)?.offerError ?? '');
  const [notice, setNotice] = useState('');
  const running = useRef(false);
  const uploading = useFileUploadStore(s => s.activeUploadsCount > 0);

  useEffect(() => {
    if (!productId) return;
    const controller = new AbortController();
    setLoading(true);
    setUnavailable(false);
    apiClient.get(`/api/v1/items/${productId}`, {signal: controller.signal}).then(({data}) => {
      if (controller.signal.aborted) return;
      const item = data.data;
      if (item?.type !== 'telegram_access' || String(item.id) !== productId || !item.telegram_access) throw new Error('Invalid item.');
      setDraft({title: item.title, description: item.description ?? '', price: String(item.price_cents / 100), coverUrl: item.cover?.url ?? '',
        coverId: item.cover_file_entry_id ?? null, chatRecordId: item.telegram_access.chat_record_id,
        duration: item.telegram_access.duration_days, storeIds: item.biolink_ids ?? []});
      setStatus(item.status);
    }).catch(() => { if (!controller.signal.aborted) setUnavailable(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [productId, retry]);

  useEffect(() => {
    const controller = new AbortController();
    setStoreFailed(false);
    apiClient.get('/api/v1/biolinks?fields_preset=editor-picker', {signal: controller.signal}).then(({data}) => {
      if (!controller.signal.aborted) {
        if (!Array.isArray(data.data)) throw new Error('Invalid storefront list.');
        setStores(data.data);
      }
    }).catch(() => { if (!controller.signal.aborted) setStoreFailed(true); });
    return () => controller.abort();
  }, [storeRetry]);

  const price = parseEtbToCents(draft.price);
  const validPrice = price !== null && price >= 100 && paidPriceError(price, getProductPricePolicy()) === null;
  const canSave = !!draft.title.trim() && validPrice && draft.chatRecordId !== null && !loading && !unavailable && !saving && !uploading && !uncertain;
  const patch = (values: Partial<OfferDraft>) => {setDraft(value => ({...value, ...values})); setNotice('');};
  const save = async (submit: boolean) => {
    if (!canSave || running.current || price === null) return;
    running.current = true;
    setSaving(true);
    setError('');
    setNotice('');
    let savedId = productId;
    try {
      const payload = {type: 'telegram_access', title: draft.title.trim(), description: draft.description, price_cents: price, currency: 'ETB',
        cover_file_entry_id: draft.coverId, biolink_ids: draft.storeIds,
        ...(!productId ? {telegram_chat_record_id: draft.chatRecordId, telegram_duration_days: draft.duration} : {})};
      const response = productId ? await apiClient.put(`/api/v1/items/${productId}`, payload) : await apiClient.post('/api/v1/items', payload);
      const item = response.data?.data;
      if (!item?.id) throw new Error('Item save was not confirmed.');
      savedId = String(item.id);
      setStatus(item.status);
      if (submit) {
        await apiClient.post(`/api/v1/items/${savedId}/submit`);
        navigate('/dashboard/items');
      } else if (!productId) {
        navigate(`/dashboard/items/${savedId}/telegram`, {replace: true});
      } else {
        setNotice('Changes saved.');
      }
    } catch (reason) {
      const message = getApiErrorMessage(reason) || 'Could not save or submit the Telegram access offer.';
      if (!productId && savedId) navigate(`/dashboard/items/${savedId}/telegram`, {replace: true, state: {offerError: message}});
      else if (!productId && isUncertainMutationOutcome(reason)) {
        setUncertain(true);
        setError('We could not confirm creation. Check My Items before trying again.');
      } else setError(message);
    } finally {
      running.current = false;
      setSaving(false);
    }
  };

  return (
    <DashboardLayout.MainSection>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle render={<h1 />}><Trans message={productId ? 'Edit Telegram access' : 'Create Telegram access'} /></DashboardLayout.SectionTitle>
        <Button type="button" variant="outline" className="min-h-11 shrink-0 max-sm:size-11 max-sm:p-0" disabled={loading || unavailable} onClick={() => setPreview(true)} aria-label="Preview"><EyeIcon data-icon="inline-start" aria-hidden="true" /><span className="hidden sm:inline"><Trans message="Preview" /></span></Button>
        <Button type="button" variant="outline" className="min-h-11 shrink-0 max-sm:size-11 max-sm:p-0" disabled={!canSave} onClick={() => void save(false)} aria-label="Save draft"><SaveIcon data-icon="inline-start" aria-hidden="true" /><span className="hidden sm:inline"><Trans message="Save" /></span></Button>
        {(status === 'draft' || status === 'rejected') && <Button type="button" className="max-sm:px-2" disabled={!canSave} onClick={() => void save(true)} aria-label="Submit for review"><SendIcon data-icon="inline-start" aria-hidden="true" /><span className="hidden sm:inline"><Trans message="Submit" /></span></Button>}
      </DashboardLayout.SectionHeader>
      <DashboardLayout.SectionContent className="overflow-y-auto">
        <div className="mx-auto flex max-w-6xl flex-col gap-4">
          <Button render={<Link to="/dashboard/items" />} variant="ghost" className="w-fit min-h-11"><ArrowLeftIcon data-icon="inline-start" aria-hidden="true" /><Trans message="All products" /></Button>
          {error && <p role="alert" className="rounded-card border border-destructive p-3 text-sm text-destructive">{error}</p>}
          {notice && <p role="status" className="text-sm">{notice}</p>}
          {loading ? <Skeleton className="h-40 w-full" /> : unavailable ? <div role="alert"><p><Trans message="Unable to load this Telegram access offer." /></p><Button variant="outline" onClick={() => setRetry(v => v + 1)}><Trans message="Retry" /></Button></div> : (
            <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
              <Card.Root className="min-w-0"><Card.Header><h2 className="text-base font-semibold"><Trans message="Product details" /></h2></Card.Header><Card.Content className="flex flex-col gap-4">
                <ProductFormField label="Product title" htmlFor="telegram-offer-title" required><Input id="telegram-offer-title" value={draft.title} maxLength={160} onChange={event => patch({title: event.target.value})} /></ProductFormField>
                <ProductFormField label="Cover image"><CreationCoverInput value={draft.coverUrl} onChange={(url, file) => patch({coverUrl: url, coverId: file?.id ?? null})} label="Cover image" /></ProductFormField>
                <ProductFormField label="Description" htmlFor="telegram-offer-description"><div className="rounded-input border border-input overflow-hidden">
                  <DeferredCreationRichTextEditor value={draft.description} onChange={description => patch({description})} autoFocus={false} contentAttributes={{id: 'telegram-offer-description', 'aria-label': 'Description'}}
                    toolbarClassName="no-scrollbar flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-border/60 px-1.5 py-1" contentClassName="prose prose-sm min-h-32 max-w-none px-3 py-2.5 dark:prose-invert" />
                </div></ProductFormField>
                <ProductFormField label="One-time price (ETB)" htmlFor="telegram-offer-price" required error={draft.price && !validPrice ? 'Enter a valid paid price of at least 1 ETB within the platform limits.' : undefined}>
                  <Input id="telegram-offer-price" type="number" min="1" step="0.01" value={draft.price} onChange={event => patch({price: event.target.value})} />
                </ProductFormField>
                <ProductFormField label="Storefront placement" description="Optional. Choose where customers can find this offer.">
                  {storeFailed && <p role="alert"><Trans message="Unable to load storefronts." /> <Button variant="outline" size="sm" onClick={() => setStoreRetry(v => v + 1)}><Trans message="Retry" /></Button></p>}
                  {stores.map(store => <label key={store.id} className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" className="size-4 accent-primary" checked={draft.storeIds.includes(store.id)} onChange={event => patch({storeIds: event.target.checked ? [...draft.storeIds, store.id] : draft.storeIds.filter(id => id !== store.id)})} />
                    {store.name}
                  </label>)}
                </ProductFormField>
              </Card.Content></Card.Root>
              <Card.Root className="min-w-0"><Card.Header><h2 className="text-base font-semibold"><Trans message="Private Telegram access" /></h2><Card.Description><Trans message="Customers pay on Linket, verify their Telegram account, then request to join." /></Card.Description></Card.Header><Card.Content className="flex flex-col gap-4">
                <TelegramChatSetup selected={draft.chatRecordId} onSelect={id => patch({chatRecordId: id})} locked={!!productId} />
                <ProductFormField label="Access duration" htmlFor="telegram-offer-duration" required description="The duration is fixed for each offer. Create a new offer to change it.">
                  <select id="telegram-offer-duration" className="min-h-11 rounded-input border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring" disabled={!!productId} value={draft.duration} onChange={event => patch({duration: Number(event.target.value)})}>
                    {terms.map(value => <option key={value} value={value}>{value === 0 ? 'No fixed expiry' : value + ' days'}</option>)}
                  </select>
                </ProductFormField>
                <p className="text-xs text-muted-foreground"><Trans message="No automatic recurring charge. If access expires, Linket can remove memberships that it granted." /></p>
              </Card.Content></Card.Root>
            </div>
          )}
        </div>
      </DashboardLayout.SectionContent>
      <ProductPreviewDialog open={preview} onOpenChange={setPreview} description={<Trans message="Private preview. Checkout and joining are disabled." />}>
        <StorefrontProductPreview draft={{title: draft.title, description: draft.description, priceCents: price ?? 0, currency: 'ETB', type: 'telegram_access', coverUrl: draft.coverUrl, telegramDurationDays: draft.duration}} store={stores.find(store => draft.storeIds.includes(store.id))} />
      </ProductPreviewDialog>
    </DashboardLayout.MainSection>
  );
}
