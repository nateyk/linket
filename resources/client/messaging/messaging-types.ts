export interface MessagingUser {
  id: number;
  name?: string | null;
  image?: string | null;
}
export interface MessagingStore {
  id: number;
  name: string;
  back_half?: string | null;
}

export interface MessagingMessage {
  id: number;
  client_id?: string | null;
  body: string;
  sender: MessagingUser;
  created_at: string;
}

export interface MessagingConversation {
  id: number;
  store: MessagingStore;
  customer: MessagingUser;
  creator: MessagingUser;
  unread_count: number;
  last_message_at?: string | null;
  last_message?: MessagingMessage | null;
  created_at: string;
}

export interface PaginatedResource<T> {
  data: T[];
  links?: Record<string, string | null>;
  meta?: {
    current_page?: number;
    last_page?: number;
    per_page?: number;
    total?: number;
    [key: string]: unknown;
  };
}

