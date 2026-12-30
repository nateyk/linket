import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage} from '@common/http/errors/parsed-api-error';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {useState} from 'react';
import {kycVerificationQueryKey, type KycVerification} from './admin-kyc-verification-queries';

type ReviewDecision = {
  id: number;
  decision: 'approve' | 'reject';
  reason?: string;
};

export function useKycReviewActions(onDeleted: () => void) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<KycVerification>();
  const [deleteTarget, setDeleteTarget] = useState<KycVerification>();
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string>();
  const refresh = () => queryClient.invalidateQueries({queryKey: kycVerificationQueryKey});

  const decision = useMutation({
    mutationFn: ({id, decision, reason}: ReviewDecision) =>
      apiClient.post(`/api/v1/admin/kyc-verifications/${id}/${decision}`,
        decision === 'reject' ? {reason} : undefined),
    onMutate: () => setActionError(undefined),
    onSuccess: async () => {
      setSelected(undefined);
      setReason('');
      await refresh();
    },
    onError: error => setActionError(getApiErrorMessage(error)),
  });
  const removal = useMutation({
    mutationFn: (id: number) => apiClient.delete(`/api/v1/admin/kyc-verifications/${id}`),
    onMutate: () => setActionError(undefined),
    onSuccess: async () => {
      setDeleteTarget(undefined);
      onDeleted();
      await refresh();
    },
    onError: error => setActionError(getApiErrorMessage(error)),
  });

  return {
    selected, deleteTarget, reason, setReason, actionError,
    saving: decision.isPending, deleting: removal.isPending,
    openReview(verification: KycVerification) {
      setActionError(undefined);
      setReason('');
      setSelected(verification);
    },
    closeReview() {
      if (!decision.isPending) {
        setSelected(undefined);
        setReason('');
        setActionError(undefined);
      }
    },
    approve() {
      if (selected && !decision.isPending) {
        decision.mutate({id: selected.id, decision: 'approve'});
      }
    },
    reject() {
      if (selected && !decision.isPending) {
        decision.mutate({id: selected.id, decision: 'reject', reason: reason.trim() || 'Documents did not pass verification.'});
      }
    },
    openDelete(verification: KycVerification) {
      setActionError(undefined);
      setDeleteTarget(verification);
    },
    closeDelete() {
      if (!removal.isPending) {
        setDeleteTarget(undefined);
        setActionError(undefined);
      }
    },
    destroy() {
      if (deleteTarget && !removal.isPending) {
        removal.mutate(deleteTarget.id);
      }
    },
  };
}
