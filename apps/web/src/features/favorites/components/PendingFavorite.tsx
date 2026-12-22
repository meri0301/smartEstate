import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useSessionStore } from '../../../shared/api/session-store.js';
import { useToast } from '../../../shared/ui/index.js';
import { useSavePending } from '../api/use-favorites.js';
import { takePending } from '../model/pending.js';

/** Finishes a save that was interrupted by signing in, wherever that ended up. */
export function PendingFavorite(): null {
  const { t } = useTranslation('favorites');
  const { show } = useToast();
  const isSignedIn = useSessionStore((state) => state.user !== null);
  const { mutate } = useSavePending({
    onSuccess: () => {
      show({ tone: 'success', title: t('savedToast') });
    },
    onError: () => {
      show({ tone: 'danger', title: t('changeFailed') });
    },
  });

  useEffect(() => {
    const listingId = isSignedIn ? takePending() : null;
    if (listingId !== null) {
      mutate(listingId);
    }
  }, [isSignedIn, mutate]);

  return null;
}
