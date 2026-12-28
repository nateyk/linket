import {apiClient, queryClient} from '@common/http/query-client';
import {useQuery} from '@tanstack/react-query';

export type CreatorFollowStatus = {
  store_id: number;
  following: boolean;
  followers_count: number;
};

export type FollowedCreator = {
  id: number;
  back_half: string;
  name: string;
  profile_config: {
    display_name?: string;
    avatar_url?: string | null;
    profile_title?: string | null;
  };
  followers_count: number;
  followed_at: string;
  user?: {
    id: number;
    name: string | null;
    image: string | null;
  } | null;
};

export const creatorFollowStatusKey = (storeId: number) => [
  'creator-follow',
  storeId,
  'status',
];

export function normalizeCreatorFollowStatus(
  payload: unknown,
  fallback: Pick<CreatorFollowStatus, 'store_id'>,
): CreatorFollowStatus {
  const data = unwrapData(payload) as Partial<CreatorFollowStatus> & {
    is_following?: boolean;
  };

  return {
    store_id: Number(data.store_id ?? fallback.store_id),
    following: Boolean(data.following ?? data.is_following),
    followers_count: Math.max(0, Number(data.followers_count ?? 0)),
  };
}

export function useCreatorFollowStatus(
  storeId: number,
  initial?: Pick<CreatorFollowStatus, 'following' | 'followers_count'>,
) {
  return useQuery<CreatorFollowStatus>({
    queryKey: creatorFollowStatusKey(storeId),
    queryFn: async () => {
      const response = await apiClient.get(`public/stores/${storeId}/follow`);
      return normalizeCreatorFollowStatus(response.data, {store_id: storeId});
    },
    initialData: initial
      ? {
          store_id: storeId,
          following: initial.following,
          followers_count: initial.followers_count,
        }
      : undefined,
    staleTime: 0,
  });
}

export async function followCreator(storeId: number) {
  const response = await apiClient.post(`creators/${storeId}/follow`);
  const status = normalizeCreatorFollowStatus(response.data, {
    store_id: storeId,
  });
  setCreatorFollowStatus(status);
  return status;
}

export async function unfollowCreator(storeId: number) {
  const response = await apiClient.delete(`creators/${storeId}/follow`);
  const status = normalizeCreatorFollowStatus(response.data, {
    store_id: storeId,
  });
  setCreatorFollowStatus(status);
  return status;
}

export function setCreatorFollowStatus(status: CreatorFollowStatus) {
  queryClient.setQueryData(creatorFollowStatusKey(status.store_id), status);
}

export function unwrapData(payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== 'object') return {};
  const record = payload as Record<string, unknown>;
  const nested = record.data;
  return nested && typeof nested === 'object'
    ? (nested as Record<string, unknown>)
    : record;
}

