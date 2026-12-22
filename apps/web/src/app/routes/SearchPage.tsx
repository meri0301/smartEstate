import { LISTING_SORTS, type ListingSort, type ListingSummary } from '@smartestate/contracts';
import { useCallback, useEffect, useMemo, useState, type JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { SaveButton } from '../../features/favorites/index.js';
import { useDistricts } from '../../features/geo/index.js';
import {
  activeFilterCount,
  applyParsedFilters,
  FilterChips,
  flattenListings,
  ListingFilters,
  ListingResults,
  parseFilters,
  toHybridFilters,
  toQuery,
  toSearchParams,
  useListingsSearch,
  type ListingFilterValues,
} from '../../features/listings/index.js';
import { ListingMap, type MapMarker } from '../../features/map/index.js';
import {
  NaturalLanguageSearch,
  SemanticNote,
  useHybridSearch,
} from '../../features/search/index.js';
import { useCurrentLocale } from '../../shared/i18n/I18nProvider.js';
import { formatAmd } from '../../shared/i18n/formatters.js';
import { Button, Card, Heading, Select, Text } from '../../shared/ui/index.js';

type View = 'list' | 'map';

/**
 * Set to `none` beside a sentence whose filters have all been removed.
 *
 * Without it that address would look exactly like a link nobody has read yet,
 * and the sentence's filters would be applied again with no chip to show it.
 */
const FILTERS_PARAM = 'filters';

/**
 * The search screen.
 *
 * Filters, sort and the chosen view all live in the query string, so the page
 * has no state of its own worth the name: it reads the URL, asks the API, and
 * renders. That makes a filtered search shareable and the back button correct
 * for free.
 */
export function SearchPage(): JSX.Element {
  const { t } = useTranslation(['listings', 'common']);
  const locale = useCurrentLocale();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const filters = useMemo(() => parseFilters(params), [params]);
  const view: View = params.get('view') === 'map' ? 'map' : 'list';
  // The sentence lives in the URL like everything else, so a ranked search is
  // shareable and the back button returns to the list it came from.
  const typed = params.get('q')?.trim();
  const query = typed === undefined || typed === '' ? undefined : typed;

  const districts = useDistricts();
  const search = useListingsSearch(toQuery(filters, locale), { enabled: query === undefined });
  const isRead = params.get(FILTERS_PARAM) === 'none' || activeFilterCount(filters) > 0;
  const hybrid = useHybridSearch({
    query,
    filters: isRead ? toHybridFilters(filters) : undefined,
    locale,
  });

  // One of the two is running at a time: a sentence is answered by a ranking,
  // anything else by the ordinary filtered page.
  const listings =
    query === undefined
      ? flattenListings(search.data)
      : (hybrid.data?.results ?? []).map((result) => result.listing);
  const isPending = query === undefined ? search.isPending : hybrid.isPending;
  const error = query === undefined ? search.error : hybrid.error;
  // What the filters match, not what has been loaded so far.
  const total = query === undefined ? search.data?.pages.at(-1)?.total : listings.length;

  const [hoveredId, setHoveredId] = useState<string | undefined>(undefined);
  const [visibleArea, setVisibleArea] = useState<string | undefined>(undefined);

  /**
   * Writes the next search to the URL.
   *
   * `nextQuery` is `null` to clear the sentence and omitted to keep it. It
   * cannot be `undefined` for "clear", because an omitted argument is also
   * `undefined` and the default would quietly put the sentence back — which is
   * exactly what the clear button did until a test caught it.
   */
  const apply = useCallback(
    (
      next: ListingFilterValues,
      nextView: View = view,
      nextQuery: string | null = null,
      options: { replace?: boolean } = {},
    ): void => {
      const search = toSearchParams(next);
      if (nextView === 'map') {
        search.set('view', 'map');
      }
      const sentence = nextQuery ?? undefined;
      if (sentence !== undefined) {
        search.set('q', sentence);
        if (activeFilterCount(next) === 0) {
          search.set(FILTERS_PARAM, 'none');
        }
      }
      setParams(search, options);
    },
    [setParams, view],
  );

  /**
   * A sentence arriving with no filters has its own read into the address bar.
   *
   * Someone who shares a ranked search sends a link with the sentence and
   * nothing else. The server reads the sentence and applies what it understood,
   * but the chips are drawn from the URL, so without this the reader would see
   * results narrowed by constraints that were nowhere on the screen — which is
   * the one thing the whole chip design exists to prevent.
   *
   * Only for an unread link. A reader who then removes every chip means it, and
   * the address says so. It replaces the history entry, because going back to the
   * unread link would only bring the reader forward again.
   */
  useEffect(() => {
    if (query === undefined || hybrid.data === undefined || isRead) {
      return;
    }
    if (Object.keys(hybrid.data.filters).length > 0) {
      apply(applyParsedFilters(hybrid.data.filters, filters), view, query, { replace: true });
    }
  }, [query, hybrid.data, isRead, filters, apply, view]);

  const hrefOf = useCallback(
    (listing: ListingSummary): string => `/${locale}/listings/${listing.publicId}`,
    [locale],
  );

  const markers: MapMarker[] = useMemo(
    () =>
      listings.map((listing) => ({
        id: listing.id,
        lat: listing.location.lat,
        lon: listing.location.lon,
        short: formatAmd(listing.priceAmd, locale, { compact: true }),
        title: listing.title,
        subtitle: `${t('listings:roomCount', { count: listing.rooms })} · ${listing.district.name[locale]}`,
      })),
    [listings, locale, t],
  );

  const openListing = useCallback(
    (id: string): void => {
      const listing = listings.find((item) => item.id === id);
      if (listing !== undefined) {
        void navigate(hrefOf(listing));
      }
    },
    [listings, navigate, hrefOf],
  );

  const areaDiffers = visibleArea !== undefined && visibleArea !== filters.bbox;

  const resultsWith = (layout: 'grid' | 'column'): JSX.Element => (
    <ListingResults
      layout={layout}
      listings={listings}
      isLoading={isPending}
      error={error}
      // A fused ranking has no stable key to page by, so there is no next page
      // to offer: `limit` is the whole answer.
      hasMore={query === undefined && search.hasNextPage}
      total={total}
      isLoadingMore={search.isFetchingNextPage}
      onLoadMore={() => {
        void search.fetchNextPage();
      }}
      onRetry={() => {
        void (query === undefined ? search.refetch() : hybrid.refetch());
      }}
      hrefOf={hrefOf}
      onHover={setHoveredId}
      actionOf={(listing) => <SaveButton listing={listing} />}
    />
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <Heading as="h1" size="lg">
          {t('listings:search.title')}
        </Heading>
        <Text tone="muted" aria-live="polite">
          {isPending
            ? t('common:loading')
            : // A search that failed found nothing out, which is not "no listings".
              error === null && t('listings:resultCount', { count: total ?? listings.length })}
        </Text>
      </div>

      <NaturalLanguageSearch
        initialQuery={query ?? ''}
        onParsed={(sentence, parsed) => {
          // The parse is applied as ordinary filters, which then appear as chips
          // the reader can remove. Nothing is searched that they cannot see.
          // The sentence goes with them, and ranks the results, but only while
          // it says something the filters do not. Once it is fully understood
          // there is nothing left to rank by, and the ordinary list is better:
          // it is complete, and it can be sorted.
          const remaining = parsed.unmapped.length > 0 ? sentence : undefined;
          apply(applyParsedFilters(parsed.filters, filters), view, remaining ?? null);
          return remaining;
        }}
        onCleared={() => {
          apply(filters, view, null);
        }}
      />

      {query !== undefined && hybrid.data !== undefined && (
        <SemanticNote
          result={hybrid.data}
          onClear={() => {
            apply(filters, view, null);
          }}
        />
      )}

      <FilterChips
        values={filters}
        districts={districts.data ?? []}
        onChange={(next) => {
          apply(next, view, query ?? null);
        }}
      />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[18rem_1fr]">
        <aside className="lg:sticky lg:top-22 lg:self-start">
          <Card tone="muted">
            <ListingFilters
              values={filters}
              districts={districts.data ?? []}
              total={isPending ? undefined : total}
              onChange={(next) => {
                apply(next, view, query ?? null);
              }}
            />
          </Card>
        </aside>

        <section className="flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            {/* A ranking is already an order; offering a sort beside it would
                claim a choice that does not exist. */}
            {query === undefined ? (
              <Select
                label={t('listings:search.sort')}
                className="max-w-xs"
                value={filters.sort}
                options={LISTING_SORTS.map((sort) => ({
                  value: sort,
                  label: t(`listings:sort.${sort}`),
                }))}
                onChange={(event) => {
                  // Only rendered when there is no sentence, so there is none
                  // to carry.
                  apply({ ...filters, sort: event.target.value as ListingSort }, view, null);
                }}
              />
            ) : (
              <div />
            )}
            <div
              className="flex items-center gap-2"
              role="group"
              aria-label={t('listings:search.view')}
            >
              <Button
                variant={view === 'list' ? 'primary' : 'outline'}
                size="sm"
                aria-pressed={view === 'list'}
                onClick={() => {
                  apply(filters, 'list', query ?? null);
                }}
              >
                {t('listings:search.viewList')}
              </Button>
              <Button
                variant={view === 'map' ? 'primary' : 'outline'}
                size="sm"
                aria-pressed={view === 'map'}
                onClick={() => {
                  apply(filters, 'map', query ?? null);
                }}
              >
                {t('listings:search.viewMap')}
              </Button>
            </div>
          </div>

          {view === 'list' ? (
            resultsWith('grid')
          ) : (
            <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
              <div className="relative">
                <ListingMap
                  markers={markers}
                  label={t('listings:map.label', { count: markers.length })}
                  activeId={hoveredId}
                  fit={filters.bbox === undefined}
                  onAreaChange={setVisibleArea}
                  onSelect={openListing}
                  className="h-[28rem] w-full overflow-hidden rounded-md border border-border xl:h-[40rem]"
                />
                {areaDiffers && (
                  <div className="absolute inset-x-0 bottom-4 flex justify-center">
                    <Button
                      size="sm"
                      onClick={() => {
                        apply({ ...filters, bbox: visibleArea }, 'map', query ?? null);
                      }}
                    >
                      {t('listings:search.searchThisArea')}
                    </Button>
                  </div>
                )}
              </div>
              <div className="max-h-[40rem] overflow-y-auto pe-2">{resultsWith('column')}</div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
