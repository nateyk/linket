const MESSAGING_DRAFT_KEY = 'linket.messaging.draft';

export interface MessagingDraft {
  storeId: number;
  body: string;
  creatorName?: string;
}
export function saveMessagingDraft(draft: MessagingDraft) {
  try {
    sessionStorage.setItem(MESSAGING_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Session storage can be unavailable in privacy modes. The message is not
    // sent in that case, so leaving it in the dialog is the safest fallback.
  }
}

export function readMessagingDraft(): MessagingDraft | null {
  try {
    const value = sessionStorage.getItem(MESSAGING_DRAFT_KEY);
    if (!value) return null;
    const draft = JSON.parse(value) as Partial<MessagingDraft>;
    if (
      typeof draft.storeId !== 'number' ||
      typeof draft.body !== 'string'
    ) {
      return null;
    }
    if (
      draft.creatorName !== undefined &&
      typeof draft.creatorName !== 'string'
    ) {
      return null;
    }
    return {
      storeId: draft.storeId,
      body: draft.body,
      ...(draft.creatorName !== undefined
        ? {creatorName: draft.creatorName}
        : {}),
    };
  } catch {
    return null;
  }
}

export function clearMessagingDraft() {
  try {
    sessionStorage.removeItem(MESSAGING_DRAFT_KEY);
  } catch {
    // Ignore unavailable session storage.
  }
}

