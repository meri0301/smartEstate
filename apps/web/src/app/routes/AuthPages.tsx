import type { JSX, ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { RegisterForm, resolveNext, SignInForm } from '../../features/auth/index.js';
import { useSessionStore } from '../../shared/api/session-store.js';
import { useCurrentLocale } from '../../shared/i18n/I18nProvider.js';

/**
 * Sends anyone with a session on to where they were going. The same rule covers
 * a successful submit, a restored session and a signed-in visitor following an
 * old link, so the forms never navigate themselves.
 */
function GuestOnly({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback?: string;
}): JSX.Element {
  const status = useSessionStore((state) => state.status);
  const locale = useCurrentLocale();
  const [params] = useSearchParams();
  if (status === 'authenticated') {
    return <Navigate to={resolveNext(params.get('next'), locale, fallback)} replace />;
  }
  return <>{children}</>;
}

export function SignInPage(): JSX.Element {
  return (
    <GuestOnly>
      <SignInForm />
    </GuestOnly>
  );
}

/** A new account goes to the picks page: saving preferences is what it is for. */
export function RegisterPage(): JSX.Element {
  return (
    <GuestOnly fallback="picks">
      <RegisterForm />
    </GuestOnly>
  );
}
