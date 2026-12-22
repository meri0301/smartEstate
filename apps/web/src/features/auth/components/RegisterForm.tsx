import { passwordSchema, registerBodySchema } from '@smartestate/contracts';
import { useState, type JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useCurrentLocale } from '../../../shared/i18n/I18nProvider.js';
import { Input, Text } from '../../../shared/ui/index.js';
import { useRegister } from '../api/use-auth.js';
import { focusField } from '../model/focus-field.js';
import { authPath } from '../model/next-path.js';
import { AuthCard } from './AuthCard.js';
import { useAuthErrorText } from './useAuthErrorText.js';

/**
 * Creating an account. The account's language is the one being read, which is
 * not asked for the same reason the review form does not ask it.
 */
export function RegisterForm(): JSX.Element {
  const { t } = useTranslation('auth');
  const locale = useCurrentLocale();
  const location = useLocation();
  const register = useRegister();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [invalid, setInvalid] = useState<ReadonlySet<string>>(new Set());
  const error = useAuthErrorText(register.error);
  const passwordRule = t('fields.passwordHint', { count: passwordSchema.minLength ?? 1 });

  const submit = (form: HTMLFormElement): void => {
    const parsed = registerBodySchema.safeParse({ displayName, email, password, locale });
    const fields = parsed.success ? [] : parsed.error.issues.map((issue) => String(issue.path[0]));
    setInvalid(new Set(fields));
    if (parsed.success) {
      register.mutate(parsed.data);
    } else {
      register.reset();
      // Reading order, not schema order.
      focusField(
        form,
        ['displayName', 'email', 'password'].find((name) => fields.includes(name)),
      );
    }
  };

  return (
    <AuthCard
      title={t('register.title')}
      intro={
        <div className="flex flex-col gap-1 rounded-md bg-accent-subtle p-4">
          <Text weight="medium">{t('register.promoTitle')}</Text>
          <Text size="sm">{t('register.promoBody')}</Text>
        </div>
      }
      submitLabel={t('register.submit')}
      isSubmitting={register.isPending}
      error={error}
      onSubmit={submit}
      footer={
        <>
          {t('register.haveAccount')}{' '}
          <Link to={authPath('sign-in', locale, location)} className="text-text underline">
            {t('register.signInInstead')}
          </Link>
        </>
      }
    >
      <Input
        label={t('fields.displayName')}
        name="displayName"
        autoComplete="name"
        maxLength={80}
        value={displayName}
        error={invalid.has('displayName') ? t('errors.displayNameInvalid') : undefined}
        onChange={(event) => {
          setDisplayName(event.target.value);
        }}
        required
      />
      <Input
        label={t('fields.email')}
        name="email"
        type="email"
        autoComplete="username"
        hint={t('fields.emailHint')}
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
        autoComplete="new-password"
        maxLength={128}
        hint={passwordRule}
        value={password}
        error={invalid.has('password') ? passwordRule : undefined}
        onChange={(event) => {
          setPassword(event.target.value);
        }}
        required
      />
    </AuthCard>
  );
}
