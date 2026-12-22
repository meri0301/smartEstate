import { useCallback, useId, useState, type JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useSessionStore } from '../../../shared/api/session-store.js';
import { useCurrentLocale } from '../../../shared/i18n/I18nProvider.js';
import { Button, cn, Text, useToast } from '../../../shared/ui/index.js';
import { useDismiss } from '../../../shared/ui/use-dismiss.js';
import { useLogout } from '../api/use-auth.js';
import { authPath } from '../model/next-path.js';

export interface AccountControlProps {
  /** 'menu' folds behind an initial, for a header; 'inline' is laid out in full. */
  layout?: 'menu' | 'inline';
  /** Called when a link is followed, so a surrounding menu can close. */
  onNavigate?: () => void;
}

/**
 * The header's account corner: a way in, or who is in and a way out.
 *
 * Outlined rather than lime, because nothing a buyer does here needs an account
 * and the header should not suggest otherwise.
 */
export function AccountControl({ layout = 'menu', onNavigate }: AccountControlProps): JSX.Element {
  const { t } = useTranslation(['auth', 'common']);
  const locale = useCurrentLocale();
  const location = useLocation();
  const user = useSessionStore((state) => state.user);
  const logout = useLogout();
  const { show } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const close = useCallback(() => {
    setIsOpen(false);
  }, []);
  const ref = useDismiss<HTMLDivElement>(isOpen, close);
  const menuId = useId();

  if (user === null) {
    return (
      <Link
        to={authPath('sign-in', locale, location)}
        onClick={onNavigate}
        className={cn(
          'inline-flex h-10 items-center justify-center rounded-full border border-border-interactive px-4',
          'font-body text-sm font-semibold whitespace-nowrap text-text hover:bg-surface-muted',
          layout === 'inline' && 'w-full',
        )}
      >
        {t('common:nav.signIn')}
      </Link>
    );
  }

  const signOut = (): void => {
    close();
    logout.mutate(undefined, {
      // The page forgets the session either way, but the cookie is the server's
      // to clear: on a shared computer that difference has to be said.
      onError: () => {
        show({
          tone: 'danger',
          title: t('errors.signOutFailed'),
          description: t('errors.signOutFailedHint'),
          duration: 0,
        });
      },
    });
  };

  const details = (
    <>
      <div className="min-w-0">
        <Text size="sm" weight="medium" className="truncate">
          {user.displayName}
        </Text>
        <Text size="sm" tone="muted" className="truncate">
          {user.email}
        </Text>
      </div>
      <Button variant="outline" size="sm" onClick={signOut} disabled={logout.isPending}>
        {t('signOut')}
      </Button>
    </>
  );

  if (layout === 'inline') {
    return <div className="flex items-center justify-between gap-4">{details}</div>;
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={menuId}
        aria-label={t('signedInAs', { name: user.displayName })}
        title={user.displayName}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
        className="flex size-10 items-center justify-center rounded-full bg-accent font-body text-sm font-semibold text-on-accent uppercase hover:bg-accent-hover"
      >
        {Array.from(user.displayName)[0]}
      </button>
      {isOpen && (
        <div
          id={menuId}
          className="absolute end-0 top-full mt-2 flex w-64 flex-col gap-4 rounded-md border border-border bg-surface p-4 shadow-overlay"
        >
          {details}
        </div>
      )}
    </div>
  );
}
