import {apiClient} from '@common/http/query-client';
import {queryOptions} from '@tanstack/react-query';

export type KycStatus = 'pending' | 'approved' | 'rejected';
type DocumentType = 'national_id' | 'passport';

export type KycVerification = {
  id: number;
  document_type: DocumentType;
  document_number: string;
  status: KycStatus;
  rejection_reason?: string | null;
  created_at?: string;
  reviewed_at?: string | null;
  documents?: Record<string, string>;
  user?: {id: number; name: string; email: string; image?: string | null};
};

type PaginationMeta = {
  current_page: number;
  last_page: number;
  total: number;
};

type CountersMeta = {
  counters: {
    pending: {total: number};
    approved: {total: number};
    rejected: {total: number};
  };
};

export const kycVerificationQueryKey = ['admin', 'kyc-verifications'] as const;

type QueueFilters = {
  verificationId?: string;
  search: string;
  status: string;
  documentType: string;
  page: number;
};

export function kycQueueOptions(filters: QueueFilters) {
  const params = new URLSearchParams({perPage: '15'});
  if (filters.verificationId) {
    params.set('verification', filters.verificationId);
  } else {
    if (filters.search) params.set('search', filters.search);
    if (filters.status !== 'all') params.set('status', filters.status);
    if (filters.documentType !== 'all') params.set('document_type', filters.documentType);
    if (filters.page > 1) params.set('page', String(filters.page));
  }
  const queryString = params.toString();

  return queryOptions({
    queryKey: [...kycVerificationQueryKey, queryString],
    queryFn: async ({signal}) => {
      const response = await apiClient.get<{
        data: KycVerification[];
        meta: PaginationMeta & CountersMeta;
      }>(`/api/v1/admin/kyc-verifications?${queryString}`, {signal});
      return response.data;
    },
  });
}
