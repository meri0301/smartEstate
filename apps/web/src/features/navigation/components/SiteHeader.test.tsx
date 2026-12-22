import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../../shared/api/query-client.js';
import { useSessionStore } from '../../../shared/api/session-store.js';
import { I18nProvider } from '../../../shared/i18n/I18nProvider.js';
import { ToastProvider } from '../../../shared/ui/index.js';
import { usePageScroll } from '../model/use-page-scroll.js';
import { SiteHeader } from './SiteHeader.js';

function Shell() {
  usePageScroll();
  return (
    <I18nProvider locale="en">
      <ToastProvider regionLabel="Notifications" dismissLabel="Dismiss">
        <SiteHeader />
        <Outlet />
      </ToastProvider>
    </I18nProvider>
  );
}

function renderAt(path: string) {
  const router = createMemoryRouter(
    [{ path: '/:locale', element: <Shell />, children: [{ path: '*', element: <p>page</p> }] }],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

afterEach(() => {
  useSessionStore.setState({ status: 'unknown', accessToken: null, user: null });
  vi.restoreAllMocks();
});

describe('SiteHeader', () => {
  it('marks the page the reader is on, including from a page beneath it', () => {
    renderAt('/en/listings/L-000001');
    const nav = within(screen.getByRole('navigation', { name: 'Main' }));
    expect(nav.getByRole('link', { name: 'Apartments' })).toHaveAttribute('aria-current', 'page');
    expect(nav.getByRole('link', { name: 'Picks' })).not.toHaveAttribute('aria-current');
  });

  it('opens a menu with everything in it, and closes it once a link is followed', async () => {
    const router = renderAt('/en/listings');
    const toggle = screen.getByRole('button', { name: 'Open menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(toggle);
    const menu = within(screen.getByRole('navigation', { name: 'Menu' }));
    expect(menu.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Apartments',
      'Picks',
      'Mortgage',
      'Valuation',
    ]);

    await userEvent.click(menu.getByRole('link', { name: 'Mortgage' }));
    expect(router.state.location.pathname).toBe('/en/mortgage');
    expect(screen.queryByRole('navigation', { name: 'Menu' })).not.toBeInTheDocument();
  });

  it('closes the menu on Escape and gives focus back to the button', async () => {
    renderAt('/en/listings');
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    await userEvent.tab();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('navigation', { name: 'Menu' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveFocus();
  });

  it('closes the account menu on a press elsewhere', async () => {
    useSessionStore.setState({
      status: 'authenticated',
      accessToken: 't',
      user: {
        id: '018f6d3e-7b6c-7c3a-9a0e-1f2b3c4d5e6f',
        email: 'ani@example.com',
        role: 'USER',
        locale: 'en',
        displayName: 'Ani',
        createdAt: '2026-09-01T00:00:00.000Z',
      },
    });
    renderAt('/en/listings');
    await userEvent.click(screen.getByRole('button', { name: 'Signed in as Ani' }));
    expect(screen.getByText('ani@example.com')).toBeInTheDocument();
    await userEvent.click(screen.getByText('page'));
    expect(screen.queryByText('ani@example.com')).not.toBeInTheDocument();
  });

  it('opens a new page at the top, but leaves a filter or language change alone', async () => {
    const router = renderAt('/en/listings');
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    await router.navigate('/en/listings?roomsMin=2');
    await router.navigate('/hy/listings?roomsMin=2');
    expect(scrollTo).not.toHaveBeenCalled();

    await router.navigate('/hy/picks');
    await waitFor(() => {
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
    });
  });
});
