/**
 * Armenian formatting the browser cannot be relied on for.
 *
 * Not every browser build carries Armenian locale data, and where it is missing
 * `Intl` answers in English without saying so: an Armenian page then reads
 * "Հրապարակվել է 4 months ago". Dates and recency are written here for every
 * browser, so they are also the same in all of them.
 */
const MONTHS = [
  'հունվարի',
  'փետրվարի',
  'մարտի',
  'ապրիլի',
  'մայիսի',
  'հունիսի',
  'հուլիսի',
  'օգոստոսի',
  'սեպտեմբերի',
  'հոկտեմբերի',
  'նոյեմբերի',
  'դեկտեմբերի',
] as const;

const pad = (value: number): string => String(value).padStart(2, '0');

/** "1 սեպտեմբերի, 2026 թ.", or "01.09.2026" when asked for something short. */
export function armenianDate(date: Date, isShort: boolean): string {
  const day = date.getDate();
  const month = date.getMonth();
  const year = String(date.getFullYear());
  return isShort
    ? `${pad(day)}.${pad(month + 1)}.${year}`
    : `${String(day)} ${String(MONTHS[month])}, ${year} թ.`;
}

export type RelativeUnit = 'year' | 'month' | 'week' | 'day' | 'hour' | 'minute' | 'second';

/** Each unit as it is counted in the past, and from now into the future. */
const UNITS: Record<RelativeUnit, readonly [past: string, future: string]> = {
  year: ['տարի', 'տարուց'],
  month: ['ամիս', 'ամսից'],
  week: ['շաբաթ', 'շաբաթից'],
  day: ['օր', 'օրից'],
  hour: ['ժամ', 'ժամից'],
  minute: ['րոպե', 'րոպեից'],
  second: ['վայրկյան', 'վայրկյանից'],
};

export function armenianRelativeTime(value: number, unit: RelativeUnit): string {
  if (unit === 'second' && Math.abs(value) < 60) {
    return 'հենց նոր';
  }
  if (unit === 'day' && value === -1) {
    return 'երեկ';
  }
  if (unit === 'day' && value === 1) {
    return 'վաղը';
  }
  const [past, future] = UNITS[unit];
  return value < 0 ? `${String(-value)} ${past} առաջ` : `${String(value)} ${future}`;
}

export function armenianList(items: readonly string[]): string {
  return items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} և ${String(items.at(-1))}`;
}

const SCALES: readonly (readonly [RegExp, string])[] = [
  [/тыс\./, 'հզր'],
  [/млн/, 'մլն'],
  [/млрд/, 'մլրդ'],
  [/трлн/, 'տրլն'],
];

/**
 * Turns a number written for a Russian reader into one for an Armenian reader.
 *
 * The two group digits and mark decimals alike, and every browser has the
 * Russian data. Only the abbreviations and the gap before a percent sign differ.
 */
export function armenianFromRussian(text: string): string {
  return SCALES.reduce(
    (out, [russian, armenian]) => out.replace(russian, armenian),
    text.replace(/\s%/, '%'),
  );
}
