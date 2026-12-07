import {useBootstrapDataStore} from '@ui/bootstrap-data/bootstrap-data-store';

export function useOwnsPortalStore(userId: number | undefined): boolean {
  return useBootstrapDataStore(({data}) => {
    return (
      userId != null &&
      (data?.stores?.some(
        store => 'user_id' in store && store.user_id === userId,
      ) ??
        false)
    );
  });
}
