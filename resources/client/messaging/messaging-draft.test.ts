/** @vitest-environment jsdom */
import {afterEach, describe, expect, test} from 'vitest';
import {
  clearMessagingDraft,
  readMessagingDraft,
  saveMessagingDraft,
} from './messaging-draft';

describe('messaging draft continuation', () => {
  afterEach(() => clearMessagingDraft());

  test('round trips a draft through session storage', () => {
    saveMessagingDraft({storeId: 42, body: 'A private question'});

    expect(readMessagingDraft()).toEqual({
      storeId: 42,
      body: 'A private question',
    });
  });

  test('rejects malformed drafts but preserves an empty store intent', () => {
    sessionStorage.setItem('linket.messaging.draft', '{"storeId":"42"}');
    expect(readMessagingDraft()).toBeNull();

    sessionStorage.setItem(
      'linket.messaging.draft',
      JSON.stringify({storeId: 42, body: ''}),
    );
    expect(readMessagingDraft()).toEqual({storeId: 42, body: ''});
  });
});
