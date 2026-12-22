import type { JSX } from 'react';
import { Outlet } from 'react-router';
import { SiteHeader } from '../../features/navigation/index.js';

/**
 * What every screen inside the product wears: the site header and the content
 * column beneath it. The landing page has the same header but lays out its own
 * bands, so this is a layout route around the app's screens rather than part of
 * `LocaleLayout`.
 */
export function AppChrome(): JSX.Element {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-content px-6 py-12">
        <Outlet />
      </main>
    </>
  );
}
