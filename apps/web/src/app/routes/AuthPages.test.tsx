import { QueryClientProvider } from '@tanstack/react-query';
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
const session = { user, accessToken: 't', tokenType: 'Bearer', expiresIn: 900 };

let auth: { status: number; body: unknown };
let sent: { path: string; body: unknown }[];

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

function refuse(status: number, code?: string): void {
  auth = { status, body: { statusCode: status, error: 'x', message: 'English text', code } };
}

beforeEach(() => {
  auth = { status: 200, body: session };
  sent = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const request = input as Request;
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/auth/')) {
      const text = await request.text();
      sent.push({ path: pathname, body: text === '' ? null : JSON.parse(text) });
      return json(auth.body, auth.status);
    }
    return json({ statusCode: 404, error: 'x', message: 'x' }, 404);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  useSessionStore.setState({ status: 'unknown', accessToken: null, user: null });
});

async function signIn(): Promise<void> {
  await userEvent.type(await screen.findByLabelText(/^Email/), 'ani@example.com');
  await userEvent.type(screen.getByLabelText(/^Password/), 'a test passphrase');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('signing in', () => {
  it('returns to the page the reader came from, and the header says who they are', async () => {
    const router = renderAt('/en/mortgage?price=5');
    await userEvent.click(await screen.findByRole('link', { name: 'Sign in' }));
    expect(router.state.location.pathname).toBe('/en/sign-in');

    await signIn();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/en/mortgage');
    });
    expect(router.state.location.search).toBe('?price=5');
    expect(
      within(screen.getByRole('banner')).getByRole('button', { name: 'Signed in as Ani' }),
    ).toBeInTheDocument();
    expect(sent).toEqual([
      {
        path: '/api/auth/login',
        body: { email: 'ani@example.com', password: 'a test passphrase' },
      },
    ]);
  });

  it.each([
    [401, 'INVALID_CREDENTIALS', 'That email and password do not match an account'],
    [401, 'ACCOUNT_DISABLED', 'This account has been disabled'],
    [429, undefined, 'Too many attempts. Wait a minute before trying again.'],
  ])('explains a %s %s and keeps the form', async (status, code, message) => {
    refuse(status, code);
    const router = renderAt('/en/sign-in');
    await signIn();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText(/^Email/)).toHaveValue('ani@example.com');
    expect(router.state.location.pathname).toBe('/en/sign-in');
  });

  it('points at empty fields without asking the server', async () => {
    renderAt('/en/sign-in');
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Email/)).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('does not show the form to someone already signed in', async () => {
    useSessionStore.setState({ status: 'authenticated', accessToken: 't', user });
    const router = renderAt('/en/sign-in');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/en');
    });
  });
});

describe('registering', () => {
  it('creates the account in the language being read', async () => {
    const router = renderAt('/ru/register?next=/ru/mortgage');
    await userEvent.type(await screen.findByLabelText(/^Ваше имя/), 'Ани');
    await userEvent.type(screen.getByLabelText(/^Эл. почта/), 'ani@example.com');
    await userEvent.type(screen.getByLabelText(/^Пароль/), 'a test passphrase');
    await userEvent.click(screen.getByRole('button', { name: 'Создать аккаунт' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/ru/mortgage');
    });
    expect(sent[0]).toMatchObject({
      path: '/api/auth/register',
      body: { displayName: 'Ани', locale: 'ru' },
    });
  });

  it('holds the password to the shared policy and reports a taken email', async () => {
    refuse(409, 'EMAIL_TAKEN');
    renderAt('/en/register');
    await userEvent.type(await screen.findByLabelText(/^Your name/), 'Ani');
    await userEvent.type(screen.getByLabelText(/^Email/), 'ani@example.com');
    const password = screen.getByLabelText(/^Password/);
    await userEvent.type(password, 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(password).toBeInvalid();
    expect(password).toHaveAccessibleDescription(/At least 10 characters/);
    expect(sent).toEqual([]);

    await userEvent.type(password, ' but longer now');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(
      await screen.findByText('An account with this email already exists'),
    ).toBeInTheDocument();
  });
});

describe('signing out', () => {
  beforeEach(() => {
    useSessionStore.setState({ status: 'authenticated', accessToken: 't', user });
  });

  it('ends the session and offers the way back in', async () => {
    auth = { status: 204, body: null };
    renderAt('/en/mortgage');
    await userEvent.click(await screen.findByRole('button', { name: 'Signed in as Ani' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    expect(sent[0]?.path).toBe('/api/auth/logout');
  });

  it('says so when the server never heard about it', async () => {
    refuse(500);
    renderAt('/en/mortgage');
    await userEvent.click(await screen.findByRole('button', { name: 'Signed in as Ani' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('Sign-out did not reach the server')).toBeInTheDocument();
  });
});
