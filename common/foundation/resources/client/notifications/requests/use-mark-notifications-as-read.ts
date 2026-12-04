import {useMutation} from '@tanstack/react-query';
import {markNotificationsAsReadOptions} from '../notifications-queries';

export function useMarkNotificationsAsRead() {
  return useMutation(markNotificationsAsReadOptions());
}
