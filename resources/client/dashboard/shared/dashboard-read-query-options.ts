import {isAxiosError, isCancel} from 'axios';

/** Read-only dashboard requests should fail promptly enough for an explicit
 * retry, rather than spend three long attempts blocking a screen. */
export const dashboardReadQueryOptions = {
  networkMode: 'always' as const,
  retry: (failureCount: number, error: unknown) => {
    if (failureCount >= 1 || isCancel(error) || !isAxiosError(error)) {
      return false;
    }
    const status = error.response?.status;
    return status === undefined || status === 408 || status >= 500;
  },
  retryDelay: 500,
};
