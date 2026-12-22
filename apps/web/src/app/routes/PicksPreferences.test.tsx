import { QueryClientProvider } from '@tanstack/react-query';
import type { MeResponse, PreferencesBody } from '@smartestate/contracts';
import { render, screen, waitFor } from '@testing-library/react';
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
const districts = ['arabkir', 'kentron'].map((slug, index) => ({
  id: `018f6d3e-7b6c-7c3a-9a0e-1f2b3c4d5e7${String(index)}`,
  slug,
  kind: 'CITY_DISTRICT',
  name: { hy: slug, ru: slug, en: slug === 'arabkir' ? 'Arabkir' : 'Kentron' },
  city: 'Yerevan',
  marz: 'Yerevan',
  centroid: { lat: 40.18, lon: 44.51 },
}));

const unsaved: NonNullable<MeResponse['profile']> = {
  displayName: 'Ani',
  phone: null,
  budgetMinAmd: 10_000_000,
  budgetMaxAmd: null,
  preferredRooms: [],
  preferredDistricts: [],
  priorities: {},
  commuteAnchor: { lat: 40.18, lon: 44.51, label: 'Work' },
  onboardingCompletedAt: null,
};

let profile: NonNullable<MeResponse['profile']>;
let saveStatus: number;
let saves: PreferencesBody[];
let asked: { preferences: unknown }[];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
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
  profile = unsaved;
  saveStatus = 200;
  saves = [];
  asked = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const request = input as Request;
    const { pathname } = new URL(request.url);
    switch (pathname) {
      case '/api/districts':
        return json(districts);
      case '/api/users/me':
        return json({ ...user, profile });
      case '/api/users/me/preferences': {
        const body = (await request.json()) as PreferencesBody;
        saves.push(body);
        profile = { ...profile, ...body, onboardingCompletedAt: '2026-12-22T00:00:00.000Z' };
        return saveStatus === 200
          ? json({ ...user, profile })
          : json({ statusCode: saveStatus, error: 'x', message: 'x' }, saveStatus);
      }
      case '/api/auth/login':
        return json({ user, accessToken: 't', tokenType: 'Bearer', expiresIn: 900 });
      case '/api/recommendations':
        asked.push((await request.json()) as { preferences: unknown });
        return json({}, 500);
      default:
        return json({}, 404);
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

describe('saved preferences', () => {
  it('saves every answer and keeps what the page does not ask about', async () => {
    signedIn();
    renderAt('/en/picks');
    const budget = await screen.findByLabelText('Budget, AMD');
    await userEvent.clear(budget);
    await userEvent.type(budget, '45000000');
    await userEvent.click(await screen.findByRole('button', { name: 'Kentron' }));
    await userEvent.selectOptions(screen.getByLabelText('floor area'), 'Very important');
    await userEvent.click(screen.getByRole('button', { name: 'Save for next time' }));

    expect(await screen.findByText('These are your saved preferences')).toBeInTheDocument();
    expect(saves).toEqual([
      {
        budgetMinAmd: 10_000_000,
        budgetMaxAmd: 45_000_000,
        preferredRooms: [2, 3, 4, 5, 6, 7, 8, 9, 10],
        preferredDistricts: ['kentron'],
        priorities: {
          price: 1,
          value: 1,
          size: 1,
          rooms: 0.8,
          location: 0.8,
          condition: 0.6,
          building: 0.4,
        },
        commuteAnchor: { lat: 40.18, lon: 44.51, label: 'Work' },
      },
    ]);
  });

  it('fills the form in on the next visit, and ranks by it', async () => {
    profile = {
      ...unsaved,
      budgetMaxAmd: 30_000_000,
      preferredRooms: [3, 4, 5],
      preferredDistricts: ['arabkir'],
      priorities: { price: 0.4, building: 0 },
      onboardingCompletedAt: '2026-12-01T00:00:00.000Z',
    };
    signedIn();
    renderAt('/en/picks');

    expect(await screen.findByText('These are your saved preferences')).toBeInTheDocument();
    expect(screen.getByLabelText('Budget, AMD')).toHaveValue(30_000_000);
    expect(screen.getByLabelText('Rooms, at least')).toHaveValue(3);
    expect(await screen.findByRole('button', { name: 'Arabkir' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByLabelText('the building')).toHaveDisplayValue('Not important');

    await userEvent.click(screen.getByRole('button', { name: 'Show my picks' }));
    await waitFor(() => {
      expect(asked).toHaveLength(1);
    });
    expect(asked[0]?.preferences).toMatchObject({
      budgetAmd: 30_000_000,
      roomsMin: 3,
      districts: ['arabkir'],
      weights: { price: 0.4, building: 0, value: 1 },
    });
    // Asking for picks is not saving.
    expect(saves).toEqual([]);
  });

  it('says so when saving fails, and lets the reader try again', async () => {
    saveStatus = 500;
    signedIn();
    renderAt('/en/picks');
    await userEvent.click(await screen.findByRole('button', { name: 'Save for next time' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved');
    expect(screen.getByRole('button', { name: 'Save for next time' })).toBeEnabled();
  });

  it('keeps a visitor’s answers through signing in', async () => {
    const router = renderAt('/en/picks');
    const budget = await screen.findByLabelText('Budget, AMD');
    await userEvent.clear(budget);
    await userEvent.type(budget, '52000000');
    await userEvent.click(
      screen.getByRole('link', { name: 'Sign in to save these for next time' }),
    );
    await userEvent.type(await screen.findByLabelText(/^Email/), 'ani@example.com');
    await userEvent.type(screen.getByLabelText(/^Password/), 'a test passphrase');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/en/picks');
    });
    expect(await screen.findByLabelText('Budget, AMD')).toHaveValue(52_000_000);
    expect(await screen.findByRole('button', { name: 'Save for next time' })).toBeInTheDocument();
    expect(window.sessionStorage).toHaveLength(0);
  });

  it('is what the register page promises, and where it leads', async () => {
    const router = renderAt('/en/register');
    expect(await screen.findByText('Get picks made for you')).toBeInTheDocument();
    signedIn();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/en/picks');
    });
  });
});
