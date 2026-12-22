import { useEffect, useId, useRef, useState, type JSX } from 'react';
import { useTranslation } from 'react-i18next';
import { Input, Text, useDraft } from '../../../shared/ui/index.js';
import { readNumber, type NumberReading, type NumberRules } from '../model/number-field.js';

/** How long typing has to pause before it is taken to be finished. */
const SETTLE_MS = 500;

type End = 'min' | 'max';

export interface NumberRangeProps {
  minLabel: string;
  /** Omitted for a filter that has a lower end only. */
  maxLabel?: string;
  min: number | undefined;
  max?: number | undefined;
  rules: NumberRules;
  onCommit: (min: number | undefined, max: number | undefined) => void;
}

/**
 * A from-and-to pair, searched once the reader has finished typing it.
 *
 * Every other control in the panel applies at once, and these used to. But a
 * price is typed a digit at a time, and each digit was a search: "1", "19" and
 * "199" are not years the API accepts, so the results were replaced by an error
 * three times on the way to 1990. The text is therefore held here until typing
 * pauses, the field is left, or Enter is pressed.
 *
 * A value that cannot be searched for is explained beside the field and the
 * results stay as they were. The inputs are `inputMode` text rather than
 * `type="number"`, because a number input silently discards what it cannot parse
 * and offers a spinner nobody wants on a price in dram.
 */
export function NumberRange({
  minLabel,
  maxLabel,
  min,
  max,
  rules,
  onCommit,
}: NumberRangeProps): JSX.Element {
  const { t } = useTranslation('listings');
  const errorId = useId();
  const { draft, setDraft, handOn } = useDraft(keyOf(min, max), {
    min: min?.toString() ?? '',
    max: max?.toString() ?? '',
  });
  const [settled, setSettled] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const readings = { min: readNumber(draft.min, rules), max: readNumber(draft.max, rules) };
  const from = valueOf(readings.min);
  const to = valueOf(readings.max);
  const isReversed = from !== undefined && to !== undefined && from > to;
  const isSearchable = !isWrong(readings.min) && !isWrong(readings.max) && !isReversed;

  const settle = (): void => {
    clearTimeout(timer.current);
    setSettled(true);
    if (isSearchable && (from !== min || to !== max)) {
      handOn(keyOf(from, to));
      onCommit(from, to);
    }
  };

  // The timer outlives the render that set it, and by the time it fires another
  // filter may have changed; it has to call the current `settle`, not its own.
  const latest = useRef(settle);
  useEffect(() => {
    latest.current = settle;
  });
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const wrong = [readings.min, readings.max].find(isWrong);
  let problem: string | undefined;
  if (wrong?.status === 'invalid') {
    problem = t('filters.notANumber');
  } else if (wrong?.status === 'out-of-range') {
    problem =
      rules.max === undefined
        ? t('filters.atLeast', { min: String(rules.min ?? 1) })
        : t('filters.between', { min: String(rules.min ?? 1), max: String(rules.max) });
  } else if (isReversed) {
    problem = t('filters.reversed');
  }
  const shown = settled ? problem : undefined;

  const field = (end: End, label: string): JSX.Element => {
    const isFaulty = shown !== undefined && (isWrong(readings[end]) || isReversed);
    return (
      <Input
        label={label}
        inputMode={rules.integer ? 'numeric' : 'decimal'}
        autoComplete="off"
        value={draft[end]}
        aria-invalid={isFaulty || undefined}
        aria-describedby={isFaulty ? errorId : undefined}
        onChange={(event) => {
          setDraft({ ...draft, [end]: event.target.value });
          setSettled(false);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            latest.current();
          }, SETTLE_MS);
        }}
        onBlur={settle}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            settle();
          }
        }}
      />
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-3">
        {field('min', minLabel)}
        {maxLabel !== undefined && field('max', maxLabel)}
      </div>
      {shown !== undefined && (
        <Text id={errorId} size="sm" tone="danger" role="alert">
          {shown}
        </Text>
      )}
    </div>
  );
}

function keyOf(min: number | undefined, max: number | undefined): string {
  return `${String(min)}|${String(max)}`;
}

function isWrong(reading: NumberReading): boolean {
  return reading.status === 'invalid' || reading.status === 'out-of-range';
}

function valueOf(reading: NumberReading): number | undefined {
  return reading.status === 'ok' ? reading.value : undefined;
}
