import type { ListingSummary } from '@smartestate/contracts';
import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { useSessionStore } from '../../../shared/api/session-store.js';
import { useCurrentLocale } from '../../../shared/i18n/I18nProvider.js';
import { Button, cn, useToast } from '../../../shared/ui/index.js';
import { authPath } from '../../auth/index.js';
import { useFavorites, useSetFavorite } from '../api/use-favorites.js';
import { rememberPending } from '../model/pending.js';

export interface SaveButtonProps {
  listing: ListingSummary;
  /** Told of every press, including a visitor's, before anything else happens. */
  onToggle?: (saved: boolean) => void;
  /** Runs before a visitor is sent to sign in, to keep what the page would lose. */
  onLeave?: () => void;
  className?: string;
}

/**
 * Keeps a listing on the account.
 *
 * A visitor sees the same button. Pressing it leads through signing in and back
 * here, with the listing saved on the way.
 */
export function SaveButton({
  listing,
  onToggle,
  onLeave,
  className,
}: SaveButtonProps): JSX.Element {
  const { t } = useTranslation('favorites');
  const locale = useCurrentLocale();
  const location = useLocation();
  const navigate = useNavigate();
  const { show } = useToast();
  const isSignedIn = useSessionStore((state) => state.user !== null);
  const favorites = useFavorites();
  const change = useSetFavorite();
  const saved = isSignedIn && (favorites.data?.items.some((i) => i.id === listing.id) ?? false);

  const press = (): void => {
    onToggle?.(!saved);
    if (!isSignedIn) {
      rememberPending(listing.id);
      onLeave?.();
      void navigate(authPath('sign-in', locale, location));
      return;
    }
    change.mutate(
      { listing, saved: !saved },
      {
        onError: () => {
          show({ tone: 'danger', title: t('changeFailed') });
        },
      },
    );
  };

  const label = t(saved ? 'saved' : 'save');
  return (
    <Button
      size="sm"
      variant={saved ? 'primary' : 'outline'}
      aria-pressed={saved}
      // A page of identical "Save" buttons is no use to a screen reader.
      aria-label={`${label} ${listing.title}`}
      onClick={press}
      className={cn(!saved && 'bg-surface', className)}
    >
      {label}
    </Button>
  );
}
