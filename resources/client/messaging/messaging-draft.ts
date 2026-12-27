const MESSAGING_DRAFT_KEY = 'linket.messaging.draft';

export interface MessagingDraft {
  storeId: number;
  body: string;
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
      typeof draft.body !== 'string' ||
      !draft.body.trim()
    ) {
      return null;
    }
    return {storeId: draft.storeId, body: draft.body};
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

