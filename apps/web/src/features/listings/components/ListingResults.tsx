import type { ListingSummary } from '@smartestate/contracts';
import type { JSX, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiError } from '../../../shared/api/api-error.js';
import { Button, Card, Skeleton, SkeletonText, Text } from '../../../shared/ui/index.js';
import { ListingCard } from './ListingCard.js';

export interface ListingResultsProps {
  listings: readonly ListingSummary[];
  isLoading: boolean;
  error: ApiError | null;
  hasMore: boolean;
  /** Everything the filters match, when the list is only the start of it. */
  total?: number | undefined;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
  /** Builds the detail path for one listing; the locale segment lives with the caller. */
  hrefOf: (listing: ListingSummary) => string;
  /**
   * 'grid' fills the width of the page; 'column' is the narrow list beside the
   * map. The choice cannot be a viewport breakpoint, because the same viewport
   * carries both layouts.
   */
  layout?: 'grid' | 'column';
  onHover?: ((id: string | undefined) => void) | undefined;
  /** The control on each card, such as a save button. */
  actionOf?: (listing: ListingSummary) => ReactNode;
}

/**
 * The result list and the three states that are not "here are some results":
 * loading, failed, and nothing matched. Each is its own visible message rather
 * than an empty grid, because an empty grid tells the reader nothing about
 * which of the three happened.
 */
export function ListingResults({
  listings,
  isLoading,
  error,
  hasMore,
  total,
  isLoadingMore,
  onLoadMore,
  onRetry,
  hrefOf,
  onHover,
  actionOf,
  layout = 'grid',
}: ListingResultsProps): JSX.Element {
  const { t } = useTranslation(['listings', 'common']);
  const gridClassName =
    layout === 'column'
      ? 'grid grid-cols-1 gap-4'
      : 'grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3';

  if (isLoading) {
    return <ResultSkeletons className={gridClassName} />;
  }

  if (error !== null) {
    return (
      <Card tone="outline" className="flex flex-col items-start gap-4">
        <Text tone="danger">{t('listings:search.error')}</Text>
        <Text size="sm" tone="muted">
          {error.message}
        </Text>
        <Button variant="outline" onClick={onRetry}>
          {t('common:actions.retry')}
        </Button>
      </Card>
    );
  }

  if (listings.length === 0) {
    return (
      <Card tone="muted" className="flex flex-col gap-2">
        <Text className="font-medium">{t('listings:noResults')}</Text>
        <Text size="sm" tone="muted">
          {t('listings:noResultsHint')}
        </Text>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <ul className={gridClassName}>
        {listings.map((listing) => (
          <ListingCard
            key={listing.id}
            listing={listing}
            to={hrefOf(listing)}
            onHover={onHover}
            action={actionOf?.(listing)}
          />
        ))}
      </ul>

      {hasMore && (
        <div className="flex flex-col items-center gap-3">
          {total !== undefined && (
            <Text size="sm" tone="muted">
              {t('listings:search.shown', { shown: listings.length, total })}
            </Text>
          )}
          <Button
            variant="outline"
            onClick={onLoadMore}
            isLoading={isLoadingMore}
            loadingLabel={t('common:loading')}
          >
            {t('common:actions.showMore')}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Placeholders in the shape of the cards they replace, so the grid does not jump. */
function ResultSkeletons({ className }: { className: string }): JSX.Element {
  const { t } = useTranslation('common');
  return (
    <div className={className} aria-busy aria-label={t('loading')}>
      {Array.from({ length: 6 }, (_, index) => (
        <Card key={index} padding="none" className="overflow-hidden">
          <Skeleton className="aspect-[4/3] w-full rounded-none" />
          <div className="flex flex-col gap-3 p-4">
            <Skeleton className="h-5 w-1/2" />
            <SkeletonText lines={2} />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </Card>
      ))}
    </div>
  );
}
