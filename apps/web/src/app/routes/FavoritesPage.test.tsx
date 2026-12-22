import { QueryClientProvider } from '@tanstack/react-query';
import type { ListingSummary } from '@smartestate/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../shared/api/query-client.js';
import { useSessionStore } from '../../shared/api/session-store.js';
import { routes } from '../router.js';

const user = {
  id: '018f6d3e-7b6c-7c3a-9a0e-1f2b3c4d5e6f',
  email: 'ani@example.com',
  role: 'USER' as const,
  locale: 'en' as const,
  displayName: 'Ani',
  createdAt: '2026-09-01T00:00:00.000Z',
};

const listing = (n: number, title: string): ListingSummary => ({
  id: `018f6d3e-7b6c-7c3a-9a0e-1f2b3c4d5e0${String(n)}`,
  publicId: `L-00000${String(n)}`,
  status: 'PUBLISHED',
  locale: 'en',
  title,
  priceAmd: 29_200_000,
  pricePerSqmAmd: 498_294,
  originalCurrency: 'AMD',
  originalPrice: null,
  priceNegotiable: false,
  rooms: 2,
  totalArea: 58.6,
  floor: 3,
  totalFloors: 5,
  buildingType: 'PANEL',
  condition: 'GOOD',
  district: { slug: 'gyumri', name: { hy: 'Գյումրի', ru: 'Гюмри', en: 'Gyumri' } },
  location: { lat: 40.79, lon: 43.85 },
  thumbnailUrl: null,
  publishedAt: '2026-09-01T00:00:00.000Z',
});
const catalogue = [listing(1, 'Sunny flat'), listing(2, 'Quiet flat')];

/** The server's side of the list, so a refetch tells the truth. */
let stored: string[];
let unavailableCount: number;
let failWrites: boolean;
let writes: string[];

function json(body: unknown, status = 200): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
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
  stored = [];
  unavailableCount = 0;
  failWrites = false;
  writes = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const request = input as Request;
    const { pathname } = new URL(request.url);
    const [, id] = /^\/api\/favorites\/(.+)$/.exec(pathname) ?? [];
    if (id !== undefined) {
      writes.push(`${request.method} ${id}`);
      if (failWrites) {
        return Promise.resolve(json({ statusCode: 500, error: 'x', message: 'x' }, 500));
      }
      stored = stored.filter((entry) => entry !== id);
      if (request.method === 'PUT') {
        stored = [id, ...stored];
      }
      return Promise.resolve(json(null, 204));
    }
    switch (pathname) {
      case '/api/favorites':
        return Promise.resolve(
          json({
            items: stored.map((entry) => catalogue.find((item) => item.id === entry)),
            unavailableCount,
          }),
        );
      case '/api/listings':
        return Promise.resolve(json({ items: catalogue, nextCursor: null }));
      case '/api/districts':
        return Promise.resolve(json([]));
      case '/api/auth/login':
        return Promise.resolve(
          json({ user, accessToken: 't', tokenType: 'Bearer', expiresIn: 900 }),
        );
      case '/api/auth/logout':
        return Promise.resolve(json(null, 204));
      default:
        return Promise.resolve(json({}, 404));
    }
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  window.localStorage.clear();
  useSessionStore.setState({ status: 'unknown', accessToken: null, user: null });
});

const signedIn = (): void => {
  useSessionStore.setState({ status: 'authenticated', accessToken: 't', user });
};
const first = String(catalogue[0]?.id);

describe('favourites', () => {
  it('saves from the search results and shows it on the favourites page', async () => {
    signedIn();
    renderAt('/en/listings');
    await userEvent.click(await screen.findByRole('button', { name: 'Save Sunny flat' }));
    expect(await screen.findByRole('button', { name: 'Saved Sunny flat' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Save Quiet flat' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('link', { name: 'Favourites' }));
    expect(await screen.findByText('1 saved apartment')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sunny flat/ })).toHaveAttribute(
      'href',
      '/en/listings/L-000001',
    );
    expect(writes).toEqual([`PUT ${first}`]);
  });

  it('removes from the page, and explains an empty one', async () => {
    stored = [first];
    signedIn();
    renderAt('/en/favorites');
    await userEvent.click(await screen.findByRole('button', { name: 'Saved Sunny flat' }));
    expect(await screen.findByText('Nothing saved yet')).toBeInTheDocument();
    expect(writes).toEqual([`DELETE ${first}`]);
  });

  it('puts the button back and says so when saving fails', async () => {
    failWrites = true;
    signedIn();
    renderAt('/en/listings');
    await userEvent.click(await screen.findByRole('button', { name: 'Save Sunny flat' }));
    expect(await screen.findByText(/could not be updated/)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Save Sunny flat' })).toBeInTheDocument();
  });

  it('finishes a visitor’s save once they have signed in', async () => {
    const router = renderAt('/en/listings?roomsMin=2');
    await userEvent.click(await screen.findByRole('button', { name: 'Save Sunny flat' }));
    expect(router.state.location.pathname).toBe('/en/sign-in');
    expect(writes).toEqual([]);

    await userEvent.type(await screen.findByLabelText(/^Email/), 'ani@example.com');
    await userEvent.type(screen.getByLabelText(/^Password/), 'a test passphrase');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Saved to your favourites')).toBeInTheDocument();
    expect(router.state.location.pathname + router.state.location.search).toBe(
      '/en/listings?roomsMin=2',
    );
    expect(await screen.findByRole('button', { name: 'Saved Sunny flat' })).toBeInTheDocument();
    expect(writes).toEqual([`PUT ${first}`]);
  });

  it('asks a visitor to sign in, and says when something was withdrawn', async () => {
    useSessionStore.setState({ status: 'anonymous' });
    renderAt('/en/favorites');
    const main = within(await screen.findByRole('main'));
    expect(main.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/en/sign-in?next=%2Fen%2Ffavorites',
    );

    unavailableCount = 2;
    signedIn();
    expect(
      await screen.findByText('2 apartments you saved are no longer listed.'),
    ).toBeInTheDocument();
  });

  it('shows nothing of the account after signing out', async () => {
    stored = [first];
    signedIn();
    renderAt('/en/favorites');
    await screen.findByText('1 saved apartment');
    await userEvent.click(screen.getByRole('button', { name: 'Signed in as Ani' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => {
      expect(screen.queryByText('Sunny flat')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Sign in to see the apartments you saved.')).toBeInTheDocument();
  });
});
