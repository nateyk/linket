import {useQuery} from '@tanstack/react-query';
import {listNotificationsOptions, notificationsBaseKey} from '../../notifications-queries';

export function useUserNotifications(params?: {perPage?: number}) {
  return useQuery(listNotificationsOptions(params));
}

useUserNotifications.key = notificationsBaseKey;
