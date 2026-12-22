/**
 * Reading a number the way people write one.
 *
 * "60 000 000", "60,000,000" and "60.000.000" are one price, and a floor area
 * may be "82.5" or "82,5" depending on the language. Pure, so every spelling can
 * be tested without rendering a field.
 */
export interface NumberRules {
  /** Whole numbers only. */
  integer: boolean;
  /** The limits the API accepts; anything outside them is a mistake, not a search. */
  min?: number;
  max?: number;
}

export type NumberReading =
  | { status: 'empty' }
  | { status: 'ok'; value: number }
  | { status: 'invalid' }
  | { status: 'out-of-range' };

/** Groups of three behind a comma, a full stop or an apostrophe. */
const GROUPED = /^\d{1,3}(?:[.,'’]\d{3})+$/;

export function readNumber(raw: string, rules: NumberRules): NumberReading {
  // \s covers the non-breaking spaces a formatted price is pasted with.
  const compact = raw.replace(/\s/g, '');
  if (compact === '') {
    return { status: 'empty' };
  }
  const grouped = GROUPED.test(compact) && (rules.integer || compact.includes(','));
  const plain = grouped ? compact.replace(/[.,'’]/g, '') : compact.replace(',', '.');
  if (!(rules.integer ? /^\d+$/ : /^\d+(?:\.\d*)?$/).test(plain)) {
    return { status: 'invalid' };
  }
  const value = Number(plain);
  if (value === 0) {
    // "From 0" is how some people write "no minimum".
    return { status: 'empty' };
  }
  if (
    value > Number.MAX_SAFE_INTEGER ||
    value < (rules.min ?? 0) ||
    value > (rules.max ?? Infinity)
  ) {
    return { status: 'out-of-range' };
  }
  return { status: 'ok', value };
}
