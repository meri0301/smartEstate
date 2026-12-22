import { describe, expect, it } from 'vitest';
import {
  armenianDate,
  armenianFromRussian,
  armenianList,
  armenianRelativeTime,
} from './armenian.js';

// Node carries full Armenian data, so it can say what a complete browser prints.
const squash = (text: string): string => text.replace(/\s/g, '');

describe('Armenian without the browser’s help', () => {
  it('writes dates the way Armenian does', () => {
    const date = new Date(2026, 8, 1, 12);
    expect(armenianDate(date, false)).toBe('1 սեպտեմբերի, 2026 թ.');
    expect(armenianDate(date, true)).toBe('01.09.2026');
    for (let month = 0; month < 12; month += 1) {
      const day = new Date(2026, month, 15, 12);
      expect(armenianDate(day, false)).toBe(
        new Intl.DateTimeFormat('hy-AM', { dateStyle: 'long' }).format(day),
      );
    }
  });

  it('counts time as a complete browser would', () => {
    const intl = new Intl.RelativeTimeFormat('hy-AM');
    for (const unit of ['year', 'month', 'week', 'day', 'hour', 'minute'] as const) {
      expect(armenianRelativeTime(-4, unit)).toBe(intl.format(-4, unit));
      expect(armenianRelativeTime(4, unit)).toBe(intl.format(4, unit));
    }
    expect(armenianRelativeTime(-1, 'day')).toBe('երեկ');
    expect(armenianRelativeTime(-5, 'second')).toBe('հենց նոր');
  });

  it('writes numbers as a complete browser would', () => {
    const amd = {
      style: 'currency',
      currency: 'AMD',
      currencyDisplay: 'narrowSymbol',
      maximumFractionDigits: 1,
    } as const;
    const cases: [number, Intl.NumberFormatOptions][] = [
      [17_900_000, amd],
      [450_000, { ...amd, notation: 'compact' }],
      [26_800_000, { ...amd, notation: 'compact' }],
      [-3_200_000_000, { ...amd, notation: 'compact' }],
      [0.489, { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' }],
      [82.1, {}],
    ];
    for (const [value, options] of cases) {
      expect(
        squash(armenianFromRussian(new Intl.NumberFormat('ru-RU', options).format(value))),
      ).toBe(squash(new Intl.NumberFormat('hy-AM', options).format(value)));
    }
  });

  it('joins lists', () => {
    expect(armenianList(['Ա'])).toBe('Ա');
    expect(armenianList(['Ա', 'Բ', 'Գ'])).toBe('Ա, Բ և Գ');
  });
});
