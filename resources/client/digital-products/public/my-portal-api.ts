import {isAccountPurchaseSurface, purchaseApiBase} from './account-purchases-paths';
import {auth} from '@common/auth/use-auth';
import {apiClient} from '@common/http/query-client';
import {isAxiosError} from 'axios';
import type {AxiosResponse} from 'axios';

async function withPortalFallback<T>(
  sanctumRequest: () => Promise<AxiosResponse<T>>,
  portalRequest: () => Promise<AxiosResponse<T>>,
): Promise<AxiosResponse<T>> {
  if (isAccountPurchaseSurface()) return sanctumRequest();
  if (!auth.isLoggedIn || (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('recovery') === '1')) {
    return portalRequest();
  }

  try {
    return await sanctumRequest();
  } catch (reason) {
    if (
      isAxiosError(reason) &&
      (reason.response?.status === 401 || reason.response?.status === 403)
    ) {
      return portalRequest();
    }
    throw reason;
  }
}

export function fetchPortalCourseLearn(
  courseId: string,
  signal?: AbortSignal,
) {
  if (isAccountPurchaseSurface()) return apiClient.get(`${purchaseApiBase(true)}/courses/${courseId}`, {signal});
  return withPortalFallback(
    () =>
      apiClient.get(`/api/v1/courses/${courseId}/learn`, {
        signal,
      }),
    () =>
      apiClient.get(`/api/v1/public/my-portal/courses/${courseId}`, {
        signal,
      }),
  );
}

export function fetchPortalLesson(
  courseId: string,
  lessonId: string,
  signal?: AbortSignal,
) {
  if (isAccountPurchaseSurface()) return apiClient.get(`${purchaseApiBase(true)}/courses/${courseId}/lessons/${lessonId}`, {signal});
  return withPortalFallback(
    () =>
      apiClient.get(
        `/api/v1/courses/${courseId}/learn/lessons/${lessonId}`,
        {signal},
      ),
    () =>
      apiClient.get(
        `/api/v1/public/my-portal/courses/${courseId}/lessons/${lessonId}`,
        {signal},
      ),
  );
}

export function completePortalLesson(courseId: string, lessonId: string) {
  if (isAccountPurchaseSurface()) return apiClient.post(`${purchaseApiBase(true)}/courses/${courseId}/lessons/${lessonId}/complete`);
  return withPortalFallback(
    () => apiClient.post(`/api/v1/course-lessons/${lessonId}/complete`),
    () =>
      apiClient.post(
        `/api/v1/public/my-portal/courses/${courseId}/lessons/${lessonId}/complete`,
      ),
  );
}
