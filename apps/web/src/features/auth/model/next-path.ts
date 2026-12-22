import { withLocalePath } from '../../../shared/i18n/detect.js';
import type { Locale } from '../../../shared/i18n/locales.js';

const AUTH_PAGES = new Set(['sign-in', 'register']);

function pageOf(pathname: string): string | undefined {
  return withLocalePath(pathname, 'en').split('/')[2];
}

/**
 * Link to an auth page that remembers where the reader was.
 *
 * The page travels in the address rather than in router state, so it survives
 * a reload and a language switch, both of which discard state.
 */
export function authPath(
  page: 'sign-in' | 'register',
  locale: Locale,
  from: { pathname: string; search: string },
): string {
  const path = `/${locale}/${page}`;
  const current = pageOf(from.pathname);
  if (current === undefined) {
    // The landing page is nowhere in particular; the auth page picks a better one.
    return path;
  }
  // Moving between the two auth pages keeps the original destination.
  const next = AUTH_PAGES.has(current)
    ? new URLSearchParams(from.search).get('next')
    : `${from.pathname}${from.search}`;
  return next === null ? path : `${path}?${new URLSearchParams({ next }).toString()}`;
}

/**
 * Where to go once signed in.
 *
 * `next` is reader-controlled, so it is never used as given: it is rebuilt as a
 * path under the current locale, which leaves no way to name another origin.
 * `fallback` is where to go when nobody said.
 */
export function resolveNext(next: string | null, locale: Locale, fallback = ''): string {
  const otherwise = withLocalePath(fallback, locale);
  if (next === null) {
    return otherwise;
  }
  const queryAt = next.indexOf('?');
  const pathname = queryAt === -1 ? next : next.slice(0, queryAt);
  const search = queryAt === -1 ? '' : next.slice(queryAt);
  if (AUTH_PAGES.has(pageOf(pathname) ?? '')) {
    return otherwise;
  }
  return `${withLocalePath(pathname, locale)}${search}`;
}
