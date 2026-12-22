import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { authPath, useMe } from '../../features/auth/index.js';
import {
  formFromProfile,
  isSaved,
  preferencesFromForm,
  storeDraft,
  type PicksForm,
} from '../../features/recommendations/index.js';
import { useUpdatePreferences } from '../../features/users/index.js';
import { useSessionStore } from '../../shared/api/session-store.js';
import { useCurrentLocale } from '../../shared/i18n/I18nProvider.js';
import { Button, Text } from '../../shared/ui/index.js';

/**
 * Keeping the answers for next time.
 *
 * Saving is a button rather than a side effect of asking for picks: trying a
 * bigger budget once should not overwrite the real one.
 */
export function SavePreferences({ form }: { form: PicksForm }): JSX.Element | null {
  const { t } = useTranslation(['picks', 'common']);
  const locale = useCurrentLocale();
  const location = useLocation();
  const status = useSessionStore((state) => state.status);
  const me = useMe();
  const save = useUpdatePreferences();

  if (status !== 'authenticated') {
    return (
      <Link
        to={authPath('sign-in', locale, location)}
        onClick={() => {
          storeDraft(form);
        }}
        className="font-body text-sm text-text underline"
      >
        {t('picks:form.signInToSave')}
      </Link>
    );
  }
  if (me.data === undefined) {
    // Saving replaces everything, so it waits until what is there is known.
    return null;
  }

  const { profile } = me.data;
  if (isSaved(form, formFromProfile(profile))) {
    return (
      <Text size="sm" tone="muted" role="status">
        {t('picks:form.saved')}
      </Text>
    );
  }
  return (
    <>
      <Button
        variant="outline"
        isLoading={save.isPending}
        loadingLabel={t('common:loading')}
        onClick={() => {
          save.mutate(preferencesFromForm(form, profile));
        }}
      >
        {t('picks:form.save')}
      </Button>
      {save.isError && (
        <Text size="sm" tone="danger" role="alert">
          {t('picks:form.saveFailed')}
        </Text>
      )}
    </>
  );
}
