import { useTranslation } from 'react-i18next';
import type { ApiError } from '../../../shared/api/api-error.js';

/** Says what went wrong in the reader's language; the API answers in English. */
export function useAuthErrorText(error: ApiError | null): string | undefined {
  const { t } = useTranslation(['auth', 'errors']);
  if (error === null) {
    return undefined;
  }
  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return t('auth:errors.invalidCredentials');
    case 'EMAIL_TAKEN':
      return t('auth:errors.emailTaken');
    case 'ACCOUNT_DISABLED':
      return t('auth:errors.accountDisabled');
  }
  switch (error.statusCode) {
    case 0:
      return `${t('errors:network')}. ${t('errors:networkHint')}`;
    case 400:
      return t('errors:validation');
    case 429:
      return `${t('errors:rateLimited')}. ${t('errors:rateLimitedHint')}`;
    default:
      return t('errors:unexpected');
  }
}
