import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { authPath } from '../../features/auth/index.js';
import { SaveButton, useFavorites } from '../../features/favorites/index.js';
import { ListingCard } from '../../features/listings/index.js';
import { useSessionStore } from '../../shared/api/session-store.js';
import { useCurrentLocale } from '../../shared/i18n/I18nProvider.js';
import { Button, Card, Heading, Text } from '../../shared/ui/index.js';

const LINK_STYLE = 'font-body text-sm font-medium text-text underline underline-offset-4';

/** Everything the account has saved, latest first. */
export function FavoritesPage(): JSX.Element {
  const { t } = useTranslation('favorites');
  return (
    <div className="flex flex-col gap-8">
      <div className="flex max-w-3xl flex-col gap-2">
        <Heading as="h1" size="lg">
          {t('title')}
        </Heading>
        <Text tone="muted">{t('intro')}</Text>
      </div>
      <Favorites />
    </div>
  );
}

function Favorites(): JSX.Element {
  const { t } = useTranslation(['favorites', 'common']);
  const locale = useCurrentLocale();
  const location = useLocation();
  const status = useSessionStore((state) => state.status);
  const favorites = useFavorites();

  if (status === 'anonymous') {
    return (
      <Card tone="muted" className="flex flex-col items-start gap-3">
        <Text>{t('favorites:signInPrompt')}</Text>
        <Link to={authPath('sign-in', locale, location)} className={LINK_STYLE}>
          {t('common:nav.signIn')}
        </Link>
      </Card>
    );
  }
  if (favorites.isError) {
    return (
      <Card tone="outline" className="flex flex-col items-start gap-4">
        <Text tone="danger" role="alert">
          {t('favorites:loadFailed')}
        </Text>
        <Button
          variant="outline"
          onClick={() => {
            void favorites.refetch();
          }}
        >
          {t('common:actions.retry')}
        </Button>
      </Card>
    );
  }
  if (favorites.data === undefined) {
    return <Text tone="muted">{t('common:loading')}</Text>;
  }

  const { items, unavailableCount } = favorites.data;
  return (
    <div className="flex flex-col gap-6">
      {items.length === 0 ? (
        <Card tone="muted" className="flex flex-col items-start gap-3">
          <Text weight="medium">{t('favorites:empty')}</Text>
          <Text size="sm" tone="muted">
            {t('favorites:emptyHint')}
          </Text>
          <Link to={`/${locale}/listings`} className={LINK_STYLE}>
            {t('favorites:browse')}
          </Link>
        </Card>
      ) : (
        <>
          <Text tone="muted" aria-live="polite">
            {t('favorites:count', { count: items.length })}
          </Text>
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                to={`/${locale}/listings/${listing.publicId}`}
                action={<SaveButton listing={listing} />}
              />
            ))}
          </ul>
        </>
      )}
      {unavailableCount > 0 && (
        <Text size="sm" tone="muted">
          {t('favorites:unavailable', { count: unavailableCount })}
        </Text>
      )}
    </div>
  );
}
