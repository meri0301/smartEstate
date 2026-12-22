import { RANKING_CRITERIA, type PreferenceWeights } from '@smartestate/contracts';
import type { JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { Select, Text } from '../../../shared/ui/index.js';
import { IMPORTANCE_LEVELS } from '../model/picks-form.js';

export interface PriorityFieldsProps {
  weights: PreferenceWeights;
  onChange: (weights: PreferenceWeights) => void;
}

/** How much each criterion matters, in words rather than numbers. */
export function PriorityFields({ weights, onChange }: PriorityFieldsProps): JSX.Element {
  const { t } = useTranslation('picks');
  const options = IMPORTANCE_LEVELS.map((level) => ({
    value: String(level.weight),
    label: t(`importance.${level.key}`),
  }));

  return (
    <fieldset className="flex flex-col gap-2">
      <legend>
        <Text size="sm" weight="medium">
          {t('form.priorities')}
        </Text>
      </legend>
      <Text size="sm" tone="muted">
        {t('form.prioritiesHint')}
      </Text>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {RANKING_CRITERIA.map((criterion) => (
          <Select
            key={criterion}
            label={
              <span className="inline-block first-letter:uppercase">
                {t(`criterion.${criterion}`)}
              </span>
            }
            options={options}
            value={String(weights[criterion])}
            onChange={(event) => {
              onChange({ ...weights, [criterion]: Number(event.target.value) });
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}
