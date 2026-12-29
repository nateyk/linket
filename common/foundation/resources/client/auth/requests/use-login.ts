import {clearPurchaseReturn, isPurchaseReceiptPath, readPurchaseReturn} from '@app/digital-products/public/account-purchases-paths';
import {
  loginOptions,
  LoginPayload,
  LoginResponse,
} from '@common/auth/auth-queries';
import {useMutation} from '@tanstack/react-query';
import {
  getBootstrapData,
  setBootstrapData,
} from '@ui/bootstrap-data/bootstrap-data-store';
import {useCallback} from 'react';
import {UseFormReturn} from 'react-hook-form';
import {onFormQueryError} from '../../http/errors/on-form-query-error';
import {useNavigate} from '../../ui/navigation/use-navigate';
import {useAuth} from '../use-auth';
import {
  completeCreatorFollowIntent,
  readCreatorFollowIntent,
} from '../creator-follow-intent';

export function useLogin(form: UseFormReturn<LoginPayload>) {
  const handleSuccess = useHandleLoginSuccess();
  return useMutation({
    ...loginOptions(),
    onSuccess: response => {
      if (!response.two_factor) {
        handleSuccess(response as LoginResponse);
      }
    },
    onError: r => onFormQueryError(r, form),
  });
}

export function useHandleLoginSuccess() {
  const navigate = useNavigate();
  const {getRedirectUri} = useAuth();

  return useCallback(
    async (response: LoginResponse) => {
      // GuestRoute may reach Purchases while bootstrap data updates and clear
      // the stored intent. Snapshot it before that render can race this callback.
      const purchaseReturn = readPurchaseReturn();
      const hasPendingMessagingIntent = hasMessagingDraft();
      const pendingFollow = readCreatorFollowIntent();
      let redirectUri = purchaseReturn ?? (pendingFollow?.returnPath
        ? pendingFollow.returnPath
        : hasPendingMessagingIntent
          ? '/myportal/messages'
          : (response.url?.intended ?? getRedirectUri()));
      if (redirectUri.includes('/oauth/')) {
        window.location.href = redirectUri;
      } else {
        setBootstrapData(response.bootstrapData);
        await completeCreatorFollowIntent();
        // get redirect uri after setting bootstrap data so it includes the new url from bootstrap data
        redirectUri = purchaseReturn ?? (pendingFollow?.returnPath
          ? pendingFollow.returnPath
          : hasPendingMessagingIntent
            ? '/myportal/messages'
            : (response.url?.intended ?? getRedirectUri()));
        const relativeRedirectUri = redirectUri.replace(
          getBootstrapData().settings.base_url,
          '',
        );
        if (isPurchaseReceiptPath(relativeRedirectUri)) {
          clearPurchaseReturn();
          window.location.href = relativeRedirectUri;
        } else {
          navigate(relativeRedirectUri, {replace: true});
        }
      }
    },
    [navigate, getRedirectUri],
  );
}

function hasMessagingDraft(): boolean {
  try {
    return !!sessionStorage.getItem('linket.messaging.draft');
  } catch {
    return false;
  }
}
