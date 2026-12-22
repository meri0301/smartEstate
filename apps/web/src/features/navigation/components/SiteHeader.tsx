import { useCallback, useId, useState, type JSX, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router';
import { useCurrentLocale } from '../../../shared/i18n/I18nProvider.js';
import { cn } from '../../../shared/ui/index.js';
import { useDismiss } from '../../../shared/ui/use-dismiss.js';
import { AccountControl } from '../../auth/index.js';
import { LanguageSwitcher } from '../../locale/index.js';
import { ThemeToggle } from '../../theme/index.js';
import { VALUATION_ID } from '../../valuation/index.js';

/** The product's places, in the order a buyer meets them. */
const PAGES = [
  { key: 'apartments', path: 'listings' },
  { key: 'picks', path: 'picks' },
  { key: 'mortgage', path: 'mortgage' },
] as const;

/**
 * The one header, on every page including the landing page.
 *
 * The design draws the landing page a header of its own, whose links only led
 * down that page. In use that meant the front door did not show what the
 * product has, and the menu changed under the reader on the first click. The
 * landing page's own sections are linked from its footer.
 *
 * It is always a single row. Below `xl`, where Armenian stops fitting, the
 * links, the account and the settings move into a menu, and only the favourites
 * stay out beside it.
 */
export function SiteHeader(): JSX.Element {
  const { t } = useTranslation();
  const locale = useCurrentLocale();
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => {
    setIsOpen(false);
  }, []);
  const ref = useDismiss<HTMLElement>(isOpen, close);
  const menuId = useId();

  const links = (className: (isActive: boolean) => string): ReactNode => (
    <>
      {PAGES.map((page) => (
        <li key={page.key}>
          <NavLink
            to={`/${locale}/${page.path}`}
            onClick={close}
            className={({ isActive }) => className(isActive)}
          >
            {t(`nav.${page.key}`)}
          </NavLink>
        </li>
      ))}
      <li>
        {/* A section of the landing page, so it is never the current page. */}
        <Link
          to={{ pathname: `/${locale}`, hash: VALUATION_ID }}
          onClick={close}
          className={className(false)}
        >
          {t('nav.valuation')}
        </Link>
      </li>
    </>
  );

  return (
    <header ref={ref} className="sticky top-0 z-[var(--se-z-sticky)] border-b border-border bg-bg">
      <div className="mx-auto flex h-16 max-w-content items-center gap-3 px-6 sm:gap-6">
        <Link to={`/${locale}`} onClick={close} className="font-display text-lg text-brand-mark">
          {t('brand')}
        </Link>

        <nav aria-label={t('nav.label')} className="hidden xl:block">
          <ul className="flex items-center gap-1">
            {links((isActive) =>
              cn(
                'block rounded-full px-3 py-1.5 font-body text-sm font-medium whitespace-nowrap',
                'transition-colors duration-[var(--se-duration-fast)] ease-standard',
                isActive ? 'bg-surface-muted text-text' : 'text-text-secondary hover:text-text',
              ),
            )}
          </ul>
        </nav>

        <div className="ms-auto flex items-center gap-2">
          <NavLink
            to={`/${locale}/favorites`}
            onClick={close}
            aria-label={t('nav.favourites')}
            title={t('nav.favourites')}
            className={({ isActive }) =>
              cn(
                'flex size-10 items-center justify-center rounded-full transition-colors',
                'duration-[var(--se-duration-fast)] ease-standard',
                isActive ? 'bg-surface-muted text-text' : 'text-text-secondary hover:text-text',
              )
            }
          >
            <Icon>
              <path d="M12 20.5s-8-4.9-8-11A4.5 4.5 0 0 1 12 6.7a4.5 4.5 0 0 1 8 2.8c0 6.1-8 11-8 11Z" />
            </Icon>
          </NavLink>

          <div className="hidden items-center gap-3 xl:flex">
            <ThemeToggle />
            <LanguageSwitcher />
            <AccountControl />
          </div>

          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={menuId}
            aria-label={t(isOpen ? 'nav.closeMenu' : 'nav.openMenu')}
            onClick={() => {
              setIsOpen(!isOpen);
            }}
            className="flex size-10 items-center justify-center rounded-full text-text hover:bg-surface-muted xl:hidden"
          >
            <Icon>
              {isOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </Icon>
          </button>
        </div>
      </div>

      {isOpen && (
        <div
          id={menuId}
          className="absolute inset-x-0 top-full flex max-h-[calc(100dvh-4rem)] flex-col gap-5 overflow-y-auto border-b border-border bg-bg px-6 py-5 shadow-overlay xl:hidden"
        >
          <nav aria-label={t('nav.menu')}>
            <ul className="flex flex-col gap-1">
              {links((isActive) =>
                cn(
                  'block rounded-sm px-3 py-3 font-body text-base font-medium',
                  isActive ? 'bg-surface-muted text-text' : 'text-text-secondary',
                ),
              )}
            </ul>
          </nav>
          <div className="border-t border-border pt-5">
            <AccountControl layout="inline" onNavigate={close} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
      )}
    </header>
  );
}

function Icon({ children }: { children: ReactNode }): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-5"
    >
      {children}
    </svg>
  );
}
