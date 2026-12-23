import {apiClient} from '@common/http/query-client';

type CreatorEvent = 'creator_cta_click' | 'registration_started' |
  'registration_completed' | 'storefront_created' | 'first_product_published';

declare global {
  interface Window {
    linketCreatorAnalytics?: {
      consent: () => boolean;
      track: (event: CreatorEvent, source?: string) => boolean;
      pageView: (path: string) => void;
    };
  }
}

export function trackCreatorEvent(event: CreatorEvent): boolean {
  return window.linketCreatorAnalytics?.track(event) ?? false;
}

export function trackRegistrationStage(stage: 'started' | 'completed'): void {
  try {
    const marker = `linket-registration-${stage}`;
    if (!sessionStorage.getItem(marker) && trackCreatorEvent(`registration_${stage}`)) {
      sessionStorage.setItem(marker, '1');
    }
  } catch {
    // Storage may be unavailable in private browsing.
  }
}

export function trackCreatorEventOnce(event: CreatorEvent, key: string): void {
  try {
    const marker = `linket-conversion:${event}:${key}`;
    if (!localStorage.getItem(marker) && trackCreatorEvent(event)) {
      localStorage.setItem(marker, '1');
    }
  } catch {
    // Storage may be unavailable in private browsing.
  }
}

const pendingKey = 'linket-pending-product-conversions';

function pendingProducts(): number[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(pendingKey) ?? '[]');
    return Array.isArray(value) ? value.filter((id): id is number =>
      Number.isSafeInteger(id) && id > 0).slice(-20) : [];
  } catch {
    return [];
  }
}

export function rememberProductSubmission(id: number): void {
  if (!window.linketCreatorAnalytics?.consent() || !Number.isSafeInteger(id) || id < 1) return;
  try {
    localStorage.setItem(pendingKey, JSON.stringify([...new Set([...pendingProducts(), id])].slice(-20)));
    void reconcileProductConversions();
  } catch {
    // Analytics must never interrupt product submission.
  }
}

export async function reconcileProductConversions(): Promise<void> {
  const ids = pendingProducts();
  if (!ids.length || !window.linketCreatorAnalytics?.consent()) return;
  try {
    const {data} = await apiClient.post<{statuses: Record<string, string>}>(
      '/creator-conversion/product-status', {product_ids: ids},
    );
    const completed = new Set<number>();
    for (const id of ids) {
      const status = data.statuses[String(id)];
      if (status === 'first') {
        trackCreatorEventOnce('first_product_published', String(id));
        completed.add(id);
      } else if (status === 'other') {
        completed.add(id);
      }
    }
    // Preserve submissions added while the request was in flight.
    localStorage.setItem(pendingKey, JSON.stringify(pendingProducts().filter(id => !completed.has(id))));
  } catch {
    // Retry on the next authenticated visit.
  }
}
