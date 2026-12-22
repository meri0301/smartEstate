import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type { FavoriteList, ListingSummary } from '@smartestate/contracts';
import type { ApiError } from '../../../shared/api/api-error.js';
import { api } from '../../../shared/api/client.js';
import { queryKeys } from '../../../shared/api/query-keys.js';
import { apiRequest } from '../../../shared/api/request.js';
import { useSessionStore } from '../../../shared/api/session-store.js';
import { useCurrentLocale } from '../../../shared/i18n/I18nProvider.js';

const MUTATION_KEY = ['favorites'] as const;

const put = (listingId: string): Promise<unknown> =>
  apiRequest(() => api.PUT('/api/favorites/{listingId}', { params: { path: { listingId } } }));

const remove = (listingId: string): Promise<unknown> =>
  apiRequest(() => api.DELETE('/api/favorites/{listingId}', { params: { path: { listingId } } }));

/**
 * The account's saved listings.
 *
 * One query answers both "what have I saved?" and "is this one saved?", so
 * every Save button on a page shares a single request and they cannot disagree.
 */
export function useFavorites(): UseQueryResult<FavoriteList, ApiError> {
  const locale = useCurrentLocale();
  const user = useSessionStore((state) => state.user);
  return useQuery({
    queryKey: queryKeys.session.favorites(user?.id, locale),
    queryFn: () => apiRequest(() => api.GET('/api/favorites', { params: { query: { locale } } })),
    enabled: user !== null,
  });
}

export interface FavoriteChange {
  listing: ListingSummary;
  saved: boolean;
}

function withChange(
  list: FavoriteList | undefined,
  { listing, saved }: FavoriteChange,
): FavoriteList | undefined {
  if (list === undefined) {
    return undefined;
  }
  const others = list.items.filter((item) => item.id !== listing.id);
  return { ...list, items: saved ? [listing, ...others] : others };
}

/**
 * Saves or removes a listing, showing the result before the server confirms it.
 *
 * Changes run one after another, so a quick save-then-remove cannot arrive out
 * of order, and the list is refetched only once the last of them is done.
 */
export function useSetFavorite(): UseMutationResult<unknown, ApiError, FavoriteChange> {
  const queryClient = useQueryClient();
  const apply = (change: FavoriteChange): void => {
    queryClient.setQueriesData<FavoriteList>(
      { queryKey: queryKeys.session.allFavorites },
      (current) => withChange(current, change),
    );
  };
  return useMutation({
    mutationKey: MUTATION_KEY,
    scope: { id: 'favorites' },
    mutationFn: ({ listing, saved }) => (saved ? put(listing.id) : remove(listing.id)),
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.session.allFavorites });
      apply(change);
    },
    onError: (_error, change) => {
      apply({ ...change, saved: !change.saved });
    },
    onSettled: async () => {
      if (queryClient.isMutating({ mutationKey: MUTATION_KEY }) === 1) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.session.allFavorites });
      }
    },
  });
}

/** Saves by id alone, for a listing chosen before the reader had signed in. */
export function useSavePending(callbacks: {
  onSuccess: () => void;
  onError: () => void;
}): UseMutationResult<unknown, ApiError, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: put,
    onSuccess: () => {
      callbacks.onSuccess();
      return queryClient.invalidateQueries({ queryKey: queryKeys.session.allFavorites });
    },
    onError: callbacks.onError,
  });
}
