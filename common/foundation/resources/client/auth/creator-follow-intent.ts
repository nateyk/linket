import {apiClient} from '@common/http/query-client';

const CREATOR_FOLLOW_INTENT_KEY = 'linket.creator-follow.intent';
const INTENT_TTL_MS = 15 * 60 * 1000;
let completionPromise: Promise<CreatorFollowIntent | null> | null = null;

export interface CreatorFollowIntent {
  storeId: number;
  returnPath: string;
  createdAt: number;
}

export function saveCreatorFollowIntent({
  storeId,
  returnPath = getCurrentPath(),
}: {
  storeId: number;
  returnPath?: string;
}): void {
  const safePath = normalizeReturnPath(returnPath);
  if (!Number.isInteger(storeId) || storeId < 1 || !safePath) return;

  try {
    sessionStorage.setItem(
      CREATOR_FOLLOW_INTENT_KEY,
      JSON.stringify({storeId, returnPath: safePath, createdAt: Date.now()}),
    );
  } catch {
    // A private browsing mode can disable session storage. In that case the
    // user can still log in, but the follow action cannot be resumed safely.
  }
}

export function readCreatorFollowIntent(): CreatorFollowIntent | null {
  try {
    const raw = sessionStorage.getItem(CREATOR_FOLLOW_INTENT_KEY);
    if (!raw) return null;

    const intent = JSON.parse(raw) as Partial<CreatorFollowIntent>;
    const storeId = intent.storeId;
    if (
      typeof storeId !== 'number' ||
      !Number.isInteger(storeId) ||
      storeId < 1 ||
      typeof intent.returnPath !== 'string' ||
      typeof intent.createdAt !== 'number' ||
      Date.now() - intent.createdAt > INTENT_TTL_MS
    ) {
      clearCreatorFollowIntent();
      return null;
    }

    const returnPath = normalizeReturnPath(intent.returnPath);
    if (!returnPath) {
      clearCreatorFollowIntent();
      return null;
    }

    return {
      storeId,
      returnPath,
      createdAt: intent.createdAt,
    };
  } catch {
    return null;
  }
}

export async function completeCreatorFollowIntent(): Promise<
  CreatorFollowIntent | null
> {
  if (completionPromise) return completionPromise;

  completionPromise = completeCreatorFollowIntentOnce();
  return completionPromise.finally(() => {
    completionPromise = null;
  });
}

async function completeCreatorFollowIntentOnce(): Promise<
  CreatorFollowIntent | null
> {
  const intent = readCreatorFollowIntent();
  if (!intent) return null;

  try {
    await apiClient.post(`creators/${intent.storeId}/follow`);
    clearCreatorFollowIntent();
    return intent;
  } catch {
    // Keep the intent for a short period so a transient API failure does not
    // silently discard the user's action. The storefront can retry manually.
    return null;
  }
}

export function clearCreatorFollowIntent(): void {
  try {
    sessionStorage.removeItem(CREATOR_FOLLOW_INTENT_KEY);
  } catch {
    // Ignore unavailable session storage.
  }
}

function getCurrentPath(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname}${window.location.search}${window.location.hash}`;
}

function normalizeReturnPath(value: string): string | null {
  if (typeof window === 'undefined' || !value.startsWith('/')) return null;

  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin || value.startsWith('//')) {
      return null;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
