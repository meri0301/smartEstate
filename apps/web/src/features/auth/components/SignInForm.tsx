import { loginBodySchema } from '@smartestate/contracts';
import { useState, type JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useCurrentLocale } from '../../../shared/i18n/I18nProvider.js';
import { Input } from '../../../shared/ui/index.js';
import { useLogin } from '../api/use-auth.js';
import { focusField } from '../model/focus-field.js';
import { authPath } from '../model/next-path.js';
import { AuthCard } from './AuthCard.js';
import { useAuthErrorText } from './useAuthErrorText.js';

/** Signing in. Success is announced by the session store; the page reacts to it. */
export function SignInForm(): JSX.Element {
  const { t } = useTranslation('auth');
  const locale = useCurrentLocale();
  const location = useLocation();
  const login = useLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [invalid, setInvalid] = useState<ReadonlySet<string>>(new Set());
  const error = useAuthErrorText(login.error);

  const submit = (form: HTMLFormElement): void => {
    const parsed = loginBodySchema.safeParse({ email, password });
    const fields = parsed.success ? [] : parsed.error.issues.map((issue) => String(issue.path[0]));
    setInvalid(new Set(fields));
    if (parsed.success) {
      login.mutate(parsed.data);
    } else {
      login.reset();
      focusField(form, fields[0]);
    }
  };

  return (
    <AuthCard
      title={t('signIn.title')}
      submitLabel={t('signIn.submit')}
      isSubmitting={login.isPending}
      error={error}
      onSubmit={submit}
      footer={
        <>
          {t('signIn.noAccount')}{' '}
          <Link to={authPath('register', locale, location)} className="text-text underline">
            {t('signIn.createOne')}
          </Link>
        </>
      }
    >
      <Input
        label={t('fields.email')}
        name="email"
        type="email"
        autoComplete="username"
        value={email}
        error={invalid.has('email') ? t('errors.emailInvalid') : undefined}
        onChange={(event) => {
          setEmail(event.target.value);
        }}
        required
      />
      <Input
        label={t('fields.password')}
        name="password"
        type="password"
        autoComplete="current-password"
        value={password}
        error={invalid.has('password') ? t('errors.passwordRequired') : undefined}
        onChange={(event) => {
          setPassword(event.target.value);
        }}
        required
      />
    </AuthCard>
  );
}
