import {apiClient} from '@common/http/query-client';
import type {CurriculumChapter, PublicDigitalProduct} from '@app/digital-products/public/digital-product-public-pages';
import type {PublicStore, PublicServiceDetail} from '@app/services/public/service-types';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {Trans} from '@ui/i18n/trans';
import {lazy, Suspense, useEffect, useState} from 'react';
import {Spinner} from '@shadcn/spinner/spinner';
import {toServicePayload, type ServiceFormState} from '../services/service-form-state';
import {parseEtbToCents} from '../digital-products/product-create-flow';

const PublicDigitalProductPage = lazy(() => import('@app/digital-products/public/digital-product-public-pages').then(module => ({default: module.PublicDigitalProductPage})));
const PublicServicePage = lazy(() => import('@app/services/public/public-service-page').then(module => ({default: module.PublicServicePage})));

function LoadingPreview() {
  return <div role="status" className="flex items-center justify-center gap-2 p-10"><Spinner /><Trans message="Loading preview..." /></div>;
}

type StoreSummary = Pick<PublicStore, 'id' | 'name'> & Partial<PublicStore>;

// A preview is never a public page request. Only the authenticated store
// editor endpoint can supply the chosen store's appearance and identity.
function usePreviewStore(store?: StoreSummary) {
  const [snapshot, setSnapshot] = useState<{id: number; store: StoreSummary}>();
  const id = store?.id;
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void apiClient.get('/api/v1/stores/' + id, {signal: controller.signal})
      .then(response => {
        if (!controller.signal.aborted && response.data?.data?.id === id) {
          setSnapshot({id, store: response.data.data});
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [id]);
  const resolved = snapshot?.id === id ? snapshot?.store : store;
  const owner = getBootstrapData()?.user;
  return {
    store: {
      id: resolved?.id ?? 0,
      name: resolved?.name ?? owner?.name ?? '',
      profile_config: resolved?.profile_config,
      user: resolved?.user,
      is_verified: !!resolved?.is_verified,
    },
    appearance: resolved?.appearance?.config ?? null,
    themeUnavailable: !!id && snapshot?.id !== id && !store?.appearance?.config,
  };
}

export type ProductPreviewDraft = {
  title: string;
  description: string;
  priceCents: number;
  freeAccess?: boolean;
  currency: string;
  type: 'digital' | 'ebook' | 'audio' | 'course' | 'telegram_access';
  telegramDurationDays?: number;
  coverUrl?: string | null;
  fileCount?: number;
  outcomes?: string[];
  curriculum?: CurriculumChapter[];
  samples?: Array<{kind: 'audio' | 'pdf'; title: string}>;
};

export function productPreviewData(draft: ProductPreviewDraft): PublicDigitalProduct {
  const chapters = draft.curriculum ?? [];
  return {
    id: 0,
    title: draft.title,
    description: draft.description,
    price_cents: draft.priceCents,
    currency: draft.currency,
    type: draft.type,
    is_course: draft.type === 'course',
    payment_mode: (draft.freeAccess ?? draft.priceCents === 0) ? 'free' : 'chapa',
    cover: draft.coverUrl ? {url: draft.coverUrl} : null,
    files_count: draft.fileCount ?? 0,
    telegram_duration_days: draft.type === 'telegram_access' ? draft.telegramDurationDays : undefined,
    learning_outcomes: draft.outcomes,
    chapters_count: chapters.length,
    lessons_count: chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0),
  };
}

function ThemeNote({unavailable}: {unavailable: boolean}) {
  return unavailable ? (
    <p role="status" className="px-4 py-2 text-center text-xs text-muted-foreground">
      <Trans message="Storefront appearance is loading or unavailable. The default theme is shown." />
    </p>
  ) : null;
}

export function StorefrontProductPreview({draft, store}: {draft: ProductPreviewDraft; store?: StoreSummary}) {
  const {store: identity, appearance, themeUnavailable} = usePreviewStore(store);
  return (
    <>
      <ThemeNote unavailable={themeUnavailable} />
      <Suspense fallback={<LoadingPreview />}>
      <PublicDigitalProductPage
        data={{biolink: identity, appearance, product: productPreviewData(draft), reviews_enabled: false}}
        previewOnly
        previewCurriculum={draft.curriculum}
        previewSamples={draft.samples}
      />
      </Suspense>
    </>
  );
}

// Editor HTML has not passed the server sanitizer. Rebuild only text and
// safe formatting elements in an inert tree, with no attributes or links.
function safeDescription(html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const safe = document.createElement('div');
  const allowed = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'blockquote', 'h2', 'h3', 'h4', 'pre', 'code']);
  function append(source: Node, target: HTMLElement) {
    if (source.nodeType === Node.TEXT_NODE) {
      target.append(document.createTextNode(source.textContent ?? ''));
      return;
    }
    if (!(source instanceof HTMLElement)) return;
    const tag = source.tagName.toLowerCase();
    if (['script', 'style', 'template', 'iframe', 'object'].includes(tag)) return;
    const next = allowed.has(tag) ? document.createElement(tag) : target;
    if (next !== target) target.append(next);
    source.childNodes.forEach(child => append(child, next));
  }
  template.content.childNodes.forEach(node => append(node, safe));
  return safe.innerHTML;
}

export function servicePreviewData(form: ServiceFormState): PublicServiceDetail {
  const values = toServicePayload(form);
  const packages = values.packages.map((item, index) => ({...item, id: item.id ?? -(index + 1), currency: 'ETB'}));
  const prices = packages.flatMap(item => item.price_cents == null ? [] : [item.price_cents]);
  return {
    id: 0,
    slug: '',
    public_url: '',
    title: values.title,
    description: safeDescription(values.description),
    short_description: values.short_description,
    category: values.category,
    skills: values.skills,
    cover: form.cover_url ? {url: form.cover_url} : null,
    gallery: form.gallery.map(item => ({id: item.id, url: item.url})),
    packages_count: packages.length,
    starting_price_cents: prices.length ? Math.min(...prices) : null,
    currency: 'ETB',
    video_url: values.video_url,
    live_demo_url: values.live_demo_url,
    packages,
    faqs: values.faqs.map((item, index) => ({...item, id: index + 1})),
    contact_channels: values.contact_channels,
  };
}

export function StorefrontServicePreview({form, store}: {form: ServiceFormState; store?: StoreSummary}) {
  const {store: identity, appearance, themeUnavailable} = usePreviewStore(store);
  return (
    <>
      <ThemeNote unavailable={themeUnavailable} />
      <Suspense fallback={<LoadingPreview />}>
      <PublicServicePage previewOnly data={{
        store: identity as PublicStore,
        appearance,
        service: servicePreviewData(form),
        inquiry_endpoint: '',
        back_url: '',
      }} />
      </Suspense>
    </>
  );
}

export function previewPriceCents(price: string) {
  return parseEtbToCents(price) ?? 0;
}
