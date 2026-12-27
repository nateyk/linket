import {apiClient} from '@common/http/query-client';
import type {
  MessagingConversation,
  MessagingMessage,
  PaginatedResource,
} from './messaging-types';

type ResourceResponse<T> = {data: T};

export async function listMessagingConversations(search?: string) {
  const response = await apiClient.get<PaginatedResource<MessagingConversation>>(
    '/api/v1/messaging/conversations',
    {params: search ? {search, per_page: 50} : {per_page: 50}},
  );
  return response.data;
}
export async function createMessagingConversation(storeId: number) {
  const response = await apiClient.post<ResourceResponse<MessagingConversation>>(
    '/api/v1/messaging/conversations',
    {store_id: storeId},
  );
  return response.data.data;
}

export async function getMessagingConversation(id: number) {
  const response = await apiClient.get<ResourceResponse<MessagingConversation>>(
    `/api/v1/messaging/conversations/${id}`,
  );
  return response.data.data;
}

export async function listMessagingMessages(
  conversationId: number,
  page = 1,
) {
  const response = await apiClient.get<PaginatedResource<MessagingMessage>>(
    `/api/v1/messaging/conversations/${conversationId}/messages`,
    {params: {page, per_page: 100}},
  );
  return response.data;
}

export async function sendMessagingMessage(
  conversationId: number,
  body: string,
) {
  const response = await apiClient.post<
    ResourceResponse<MessagingMessage> & {created?: boolean}
  >(`/api/v1/messaging/conversations/${conversationId}/messages`, {
    body,
    client_id: crypto.randomUUID(),
  });
  return response.data;
}

export async function markMessagingConversationRead(conversationId: number) {
  await apiClient.post(
    `/api/v1/messaging/conversations/${conversationId}/read`,
  );
}

export async function getMessagingUnreadCount() {
  const response = await apiClient.get<{count: number}>(
    '/api/v1/messaging/unread-count',
  );
  return response.data.count;
}

