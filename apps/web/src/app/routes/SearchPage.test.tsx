import { QueryClientProvider } from '@tanstack/react-query';
import type { District, ListingsPage } from '@smartestate/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../shared/api/query-client.js';
import { routes } from '../router.js';

/**
 * The map is WebGL, which jsdom does not have, so the module is replaced by a
 * marker element. What the map does with its data is covered by the unit tests
 * in `features/map/model`; what matters here is that choosing the map view
 * hands it the listings that were found.
 */
vi.mock('../../features/map/index.js', () => ({
  ListingMap: ({ markers, label }: { markers: unknown[]; label: string }) => (
    <div data-testid="map" aria-label={label}>
      {markers.length}
    </div>
  ),
}));

const listing = (overrides: Partial<ListingsPage['items'][number]> = {}) => ({
  id: '018f6d3e-7b6c-7c3a-9a0e-1f2b3c4d5e6f',
  publicId: 'L-ABC234',
  status: 'PUBLISHED' as const,
  locale: 'en' as const,
  title: 'Bright three-room flat',
  priceAmd: 45_000_000,
  pricePerSqmAmd: 625_000,
  originalCurrency: 'AMD' as const,
  originalPrice: null,
  priceNegotiable: false,
  rooms: 3,
  totalArea: 72,
  floor: 4,
  totalFloors: 9,
  buildingType: 'STONE' as const,
  condition: 'GOOD' as const,
  district: { slug: 'arabkir', name: { hy: 'Արաբկիր', ru: 'Арабкир', en: 'Arabkir' } },
  location: { lat: 40.2, lon: 44.5 },
  thumbnailUrl: null,
  publishedAt: '2026-09-01T00:00:00.000Z',
  ...overrides,
});

const districts: District[] = [
  {
    id: '018f6d3e-7b6c-7c3a-9a0e-1f2b3c4d5e70',
    slug: 'arabkir',
    kind: 'CITY_DISTRICT',
    name: { hy: 'Արաբկիր', ru: 'Арабкир', en: 'Arabkir' },
    city: 'Yerevan',
    marz: 'Yerevan',
    centroid: { lat: 40.2, lon: 44.5 },
  },
  {
    id: '018f6d3e-7b6c-7c3a-9a0e-1f2b3c4d5e71',
    slug: 'kentron',
    kind: 'CITY_DISTRICT',
    name: { hy: 'Կենտրոն', ru: 'Кентрон', en: 'Kentron' },
    city: 'Yerevan',
    marz: 'Yerevan',
    centroid: { lat: 40.18, lon: 44.51 },
  },
];

const json = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

/** Every search request the page made, newest last. */
const searchUrls: URL[] = [];
const hybridUrls: URL[] = [];
/** The filters each ranked search was sent, undefined where it sent none. */
const hybridFilters: unknown[] = [];

/** What the parse endpoint should answer with, when a test exercises it. */
const parseStub: { filters: Record<string, unknown>; unmapped: string[]; status: number } = {
  filters: {},
  unmapped: [],
  status: 200,
};

/** What the hybrid endpoint should answer with, when a test exercises it. */
const hybridStub: {
  arms: string[];
  semanticSkipped?: string;
  unmapped: string[];
  results: ReturnType<typeof listing>[];
} = { arms: ['lexical', 'semantic'], unmapped: [], results: [] };

function stubApi(page: ListingsPage): void {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL((input as Request).url);
    if (url.pathname === '/api/districts') {
      return Promise.resolve(json(districts));
    }
    if (url.pathname === '/api/search/parse') {
      return Promise.resolve(
        parseStub.status === 200
          ? json({
              query: 'typed',
              filters: parseStub.filters,
              unmapped: parseStub.unmapped,
              source: 'no-provider',
            })
          : new Response(
              JSON.stringify({ statusCode: parseStub.status, error: 'x', message: 'no' }),
              { status: parseStub.status, headers: { 'content-type': 'application/json' } },
            ),
      );
    }
    if (url.pathname === '/api/search/hybrid') {
      hybridUrls.push(url);
      hybridFilters.push(((await (input as Request).json()) as { filters?: unknown }).filters);
      return Promise.resolve(
        json({
          query: 'typed',
          filters: parseStub.filters,
          unmapped: hybridStub.unmapped,
          parseSource: 'no-provider',
          arms: hybridStub.arms,
          ...(hybridStub.semanticSkipped === undefined
            ? {}
            : { semanticSkipped: hybridStub.semanticSkipped }),
          rrfK: 60,
          results: hybridStub.results.map((item, index) => ({
            listing: item,
            rank: index + 1,
            score: 0.03 - index * 0.001,
            ranks: { lexical: index + 1, semantic: index + 2 },
          })),
        }),
      );
    }
    if (url.pathname === '/api/listings') {
      searchUrls.push(url);
      return Promise.resolve(json(page));
    }
    return Promise.resolve(new Response('{}', { status: 404 }));
  });
}

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  searchUrls.length = 0;
  parseStub.filters = {};
  parseStub.unmapped = [];
  hybridUrls.length = 0;
  hybridFilters.length = 0;
  hybridStub.arms = ['lexical', 'semantic'];
  hybridStub.semanticSkipped = undefined;
  hybridStub.unmapped = [];
  hybridStub.results = [];
  parseStub.status = 200;
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('the search screen', () => {
  it('lists what the API returned, with the price, size and district of each', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    renderAt('/en/listings');

    const card = await screen.findByRole('link', { name: /Bright three-room flat/ });
    expect(within(card).getByText('Arabkir')).toBeInTheDocument();
    expect(within(card).getByText('3 rooms · 72 m² · Floor 4 of 9')).toBeInTheDocument();
    expect(card).toHaveAttribute('href', '/en/listings/L-ABC234');
  });

  it('says so when nothing matched, rather than showing an empty grid', async () => {
    stubApi({ items: [], nextCursor: null, total: 0 });
    renderAt('/en/listings');

    expect(await screen.findByText('No listings match these filters')).toBeInTheDocument();
  });

  it('reads the filters out of the URL and sends them to the API', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    renderAt('/en/listings?priceMax=50000000&districts=arabkir&hasElevator=true');

    await screen.findByRole('link', { name: /Bright three-room flat/ });
    const url = searchUrls.at(-1);
    expect(url?.searchParams.get('priceMax')).toBe('50000000');
    expect(url?.searchParams.get('districts')).toBe('arabkir');
    expect(url?.searchParams.get('hasElevator')).toBe('true');
    expect(url?.searchParams.get('locale')).toBe('en');
  });

  it('puts a filter chosen in the panel into the URL, so the search can be shared', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    const router = renderAt('/en/listings');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Kentron' }));

    await waitFor(() => {
      expect(router.state.location.search).toContain('districts=kentron');
    });
    await waitFor(() => {
      expect(searchUrls.at(-1)?.searchParams.get('districts')).toBe('kentron');
    });
  });

  it('changes the sort through the URL as well', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    const router = renderAt('/en/listings');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Sort by' }),
      'price_per_sqm_asc',
    );

    await waitFor(() => {
      expect(router.state.location.search).toContain('sort=price_per_sqm_asc');
    });
    expect(searchUrls.at(-1)?.searchParams.get('sort')).toBe('price_per_sqm_asc');
  });

  it('clears every filter but keeps the sort', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    const router = renderAt('/en/listings?sort=price_asc&districts=arabkir&hasParking=true');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    await userEvent.click(screen.getByRole('button', { name: 'Clear 2 filters' }));

    await waitFor(() => {
      expect(router.state.location.search).toBe('?sort=price_asc');
    });
  });

  it('hands the map the listings it found when the reader switches view', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    const router = renderAt('/en/listings');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    await userEvent.click(screen.getByRole('button', { name: 'Map' }));

    const map = await screen.findByTestId('map');
    expect(map).toHaveTextContent('1');
    expect(map).toHaveAttribute('aria-label', 'Map with 1 listing');
    // The view is part of the address, so the map can be linked to.
    expect(router.state.location.search).toContain('view=map');
  });

  it('offers more results only while the API says there are more', async () => {
    stubApi({ items: [listing()], nextCursor: 'next', total: 340 });
    renderAt('/en/listings');
    await screen.findByRole('link', { name: /Bright three-room flat/ });
    expect(screen.getByRole('button', { name: 'Show more' })).toBeInTheDocument();
    // The count is of everything that matched, not of the page that was loaded.
    expect(screen.getByText('340 listings')).toBeInTheDocument();
    expect(screen.getByText('1 of 340 shown')).toBeInTheDocument();
  });

  it('shows a chip for every filter in force, however it got there', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    renderAt('/en/listings?districts=arabkir&priceMax=60000000');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    expect(screen.getByText('Filtering by')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Arabkir' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Remove Up to/ })).toBeInTheDocument();
  });

  it('removes a filter when its chip is dismissed', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    const router = renderAt('/en/listings?districts=arabkir&priceMax=60000000');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    await userEvent.click(screen.getByRole('button', { name: 'Remove Arabkir' }));

    await waitFor(() => {
      expect(router.state.location.search).not.toContain('districts');
    });
    expect(router.state.location.search).toContain('priceMax=60000000');
  });

  it('turns a typed sentence into filters the reader can see and change', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    parseStub.filters = { roomsMin: 2, roomsMax: 2, districts: ['kentron'] };
    const router = renderAt('/en/listings');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    await userEvent.type(
      screen.getByRole('textbox', { name: /Describe what you are looking for/ }),
      '2 rooms in Kentron',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Read it' }));

    await waitFor(() => {
      expect(router.state.location.search).toContain('districts=kentron');
    });
    expect(router.state.location.search).toContain('roomsMin=2');
    expect(await screen.findByRole('button', { name: 'Remove Kentron' })).toBeInTheDocument();
  });

  it('answers the phrases no filter could express, by ranking on them', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    parseStub.filters = { districts: ['kentron'] };
    parseStub.unmapped = ['quiet', 'school'];
    hybridStub.unmapped = ['quiet', 'school'];
    hybridStub.results = [listing({ title: 'Quiet flat by the park' })];
    renderAt('/en/listings');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    await userEvent.type(
      screen.getByRole('textbox', { name: /Describe what you are looking for/ }),
      'quiet flat near a school in Kentron',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Read it' }));

    expect(
      await screen.findByText(/Ranked partly by what the descriptions mean, for: quiet, school/),
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Quiet flat by the park/ })).toBeInTheDocument();
  });

  it('puts the sentence in the address, so a ranked search is shareable', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    parseStub.unmapped = ['quiet', 'school'];
    hybridStub.results = [listing()];
    const router = renderAt('/en/listings');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    await userEvent.type(
      screen.getByRole('textbox', { name: /Describe what you are looking for/ }),
      'quiet flat near a school',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Read it' }));

    await waitFor(() => {
      expect(router.state.location.search).toContain('q=quiet+flat+near+a+school');
    });
  });

  it('ranks rather than lists when the address carries a sentence', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    hybridStub.results = [listing({ title: 'Ranked first' })];
    renderAt('/en/listings?q=quiet%20flat');

    expect(await screen.findByRole('link', { name: /Ranked first/ })).toBeInTheDocument();
    // The ordinary paginated search must not also run: one answer is shown and
    // paying for the other would be waste the reader never sees.
    expect(searchUrls).toHaveLength(0);
    expect(hybridUrls).toHaveLength(1);
  });

  it('offers no sort beside a ranking, because the ranking is the order', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    hybridStub.results = [listing()];
    renderAt('/en/listings?q=quiet%20flat');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    expect(screen.queryByRole('combobox', { name: 'Sort' })).not.toBeInTheDocument();
  });

  it('says when it could only match words, rather than pretending it matched meaning', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    hybridStub.arms = ['lexical'];
    hybridStub.semanticSkipped = 'not-indexed';
    hybridStub.results = [listing()];
    renderAt('/en/listings?q=quiet%20flat');

    expect(await screen.findByText(/have not been indexed for meaning yet/)).toBeInTheDocument();
  });

  it('returns to the ordinary list when the sentence is cleared', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    hybridStub.results = [listing()];
    const router = renderAt('/en/listings?q=quiet%20flat&districts=arabkir');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    await userEvent.click(screen.getByRole('button', { name: 'Clear the sentence' }));

    await waitFor(() => {
      expect(router.state.location.search).not.toContain('q=');
    });
    // The filters survive: clearing the sentence is not clearing the search.
    expect(router.state.location.search).toContain('districts=arabkir');
  });

  it('leaves the filters alone when the sentence cannot be read at all', async () => {
    stubApi({ items: [listing()], nextCursor: null, total: 1 });
    parseStub.status = 503;
    const router = renderAt('/en/listings?districts=arabkir');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    await userEvent.type(
      screen.getByRole('textbox', { name: /Describe what you are looking for/ }),
      'anything',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Read it' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be read/);
    // The filters that were already applied keep working.
    expect(router.state.location.search).toContain('districts=arabkir');
  });

  it('reports a failed search and offers to try again', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = new URL((input as Request).url);
      if (url.pathname === '/api/districts') {
        return Promise.resolve(json(districts));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ statusCode: 400, error: 'Bad Request', message: 'Nope' }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        }),
      );
    });
    renderAt('/en/listings');

    expect(await screen.findByText('The search could not be completed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('folds the filters away on a small screen, and leads from them to the results', async () => {
    stubApi({ items: [listing()], nextCursor: 'next', total: 340 });
    renderAt('/en/listings?districts=arabkir&hasParking=true');
    await screen.findByRole('link', { name: /Bright three-room flat/ });

    // jsdom has no viewport, so what is asserted is the state and not the layout.
    const toggle = screen.getByRole('button', { name: 'Filters (2)' });
    const body = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(body).toHaveClass('max-lg:hidden');

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(body).not.toHaveClass('max-lg:hidden');

    // Choosing a filter must not fold the panel under the reader's finger.
    await userEvent.click(screen.getByRole('checkbox', { name: 'Kentron' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await userEvent.click(await screen.findByRole('button', { name: 'Show 340 listings' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });

  describe('typing a number', () => {
    const field = (name: string, index = 0): HTMLElement => {
      const found = screen.getAllByRole('textbox', { name })[index];
      if (found === undefined) {
        throw new Error(`no field ${name}`);
      }
      return found;
    };
    const open = async (path = '/en/listings') => {
      stubApi({ items: [listing()], nextCursor: null, total: 1 });
      const router = renderAt(path);
      await screen.findByRole('link', { name: /Bright three-room flat/ });
      return router;
    };

    it('searches once, for the whole number', async () => {
      const router = await open();
      const before = searchUrls.length;

      await userEvent.type(field('Built from'), '1990');

      await waitFor(() => {
        expect(router.state.location.search).toBe('?yearMin=1990');
      });
      await waitFor(() => {
        expect(searchUrls.slice(before).map((url) => url.searchParams.get('yearMin'))).toEqual([
          '1990',
        ]);
      });
    });

    it('searches at once on Enter', async () => {
      const router = await open();
      await userEvent.type(field('Built from'), '1990{Enter}');
      expect(router.state.location.search).toBe('?yearMin=1990');
    });

    it.each([
      ['82.5', '82.5'],
      ['82,5', '82.5'],
    ])('accepts an area of %s', async (typed, sent) => {
      const router = await open();
      await userEvent.type(field('Area from, m²'), typed);
      await userEvent.tab();
      expect(router.state.location.search).toBe(`?areaMin=${sent}`);
      expect(field('Area from, m²')).toHaveValue(typed);
    });

    it('accepts a price pasted with spaces', async () => {
      const router = await open();
      await userEvent.click(field('To'));
      await userEvent.paste('60 000 000');
      await userEvent.tab();
      expect(router.state.location.search).toBe('?priceMax=60000000');
    });

    it('explains a range that is the wrong way round and keeps the results', async () => {
      const router = await open('/en/listings?priceMin=30000000');
      await userEvent.type(field('To'), '6');
      await userEvent.tab();

      expect(screen.getByRole('alert')).toHaveTextContent('“From” is larger than “To”.');
      expect(router.state.location.search).toBe('?priceMin=30000000');
      expect(screen.getByRole('link', { name: /Bright three-room flat/ })).toBeInTheDocument();
    });

    it('explains a room count nobody can search for', async () => {
      const router = await open();
      await userEvent.type(field('From', 1), '20');
      await userEvent.tab();
      expect(screen.getByRole('alert')).toHaveTextContent('Enter a number from 1 to 10.');
      expect(router.state.location.search).toBe('');
    });

    it('follows the address when a filter goes away by other means', async () => {
      const router = await open('/en/listings?yearMin=1990');
      expect(field('Built from')).toHaveValue('1990');

      await userEvent.click(screen.getByRole('button', { name: 'Remove Built from 1990' }));
      await waitFor(() => {
        expect(field('Built from')).toHaveValue('');
      });

      await router.navigate(-1);
      await waitFor(() => {
        expect(field('Built from')).toHaveValue('1990');
      });
    });

    it('does not lose a number still being typed when another filter is ticked', async () => {
      const router = await open();
      await userEvent.type(field('Built from'), '1990');
      await userEvent.click(screen.getByRole('checkbox', { name: 'Kentron' }));

      await waitFor(() => {
        expect(router.state.location.search).toContain('districts=kentron');
      });
      expect(router.state.location.search).toContain('yearMin=1990');
    });
  });

  describe('a sentence and the filters beside it', () => {
    it('sends the filters only the panel can set', async () => {
      stubApi({ items: [], nextCursor: null, total: 0 });
      hybridStub.results = [listing()];
      renderAt('/en/listings?q=quiet&docsVerified=true&yearMin=1990');
      await screen.findByRole('link', { name: /Bright three-room flat/ });

      expect(hybridFilters).toEqual([{ docsVerified: true, yearMin: 1990 }]);
    });

    it('reads a bare link once, and stays unfiltered after the last chip is removed', async () => {
      stubApi({ items: [], nextCursor: null, total: 0 });
      parseStub.filters = { districts: ['kentron'] };
      hybridStub.results = [listing()];
      const router = renderAt('/en/listings?q=quiet%20flat%20in%20Kentron');

      await userEvent.click(await screen.findByRole('button', { name: 'Remove Kentron' }));

      await waitFor(() => {
        expect(hybridFilters.at(-1)).toEqual({});
      });
      expect(hybridFilters[0]).toBeUndefined();
      expect(router.state.location.search).toContain('filters=none');
      expect(screen.queryByRole('button', { name: 'Remove Kentron' })).not.toBeInTheDocument();
    });

    it('lists rather than ranks when the filters said everything', async () => {
      stubApi({ items: [listing()], nextCursor: null, total: 1 });
      parseStub.filters = { districts: ['kentron'] };
      const router = renderAt('/en/listings');
      const box = await screen.findByRole('textbox', { name: /Describe what you are looking for/ });
      await userEvent.type(box, 'flat in Kentron{Enter}');

      await waitFor(() => {
        expect(router.state.location.search).toBe('?districts=kentron');
      });
      expect(hybridUrls).toHaveLength(0);
      expect(screen.getByRole('combobox', { name: 'Sort by' })).toBeInTheDocument();
      // The words stay in the box, to be added to.
      expect(box).toHaveValue('flat in Kentron');
    });

    it('empties the box with the sentence, and clears the sentence with the box', async () => {
      stubApi({ items: [listing()], nextCursor: null, total: 1 });
      hybridStub.results = [listing()];
      const router = renderAt('/en/listings?q=quiet%20flat');
      const box = await screen.findByRole('textbox', { name: /Describe what you are looking for/ });
      expect(box).toHaveValue('quiet flat');

      await userEvent.click(await screen.findByRole('button', { name: 'Clear the sentence' }));
      await waitFor(() => {
        expect(box).toHaveValue('');
      });

      await router.navigate(-1);
      await waitFor(() => {
        expect(box).toHaveValue('quiet flat');
      });
      await userEvent.clear(box);
      await userEvent.click(screen.getByRole('button', { name: 'Read it' }));
      await waitFor(() => {
        expect(router.state.location.search).not.toContain('q=');
      });
    });
  });
});
