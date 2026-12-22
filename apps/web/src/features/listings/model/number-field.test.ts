import { describe, expect, it } from 'vitest';
import { readNumber } from './number-field.js';

const whole = { integer: true };
const decimal = { integer: false };

describe('readNumber', () => {
  it.each([
    '60000000',
    '60 000 000',
    '60\u00a0000\u202f000',
    '60,000,000',
    '60.000.000',
    " 60'000'000 ",
  ])('reads %j as one price', (raw) => {
    expect(readNumber(raw, whole)).toEqual({ status: 'ok', value: 60_000_000 });
  });

  it.each([
    ['82.5', 82.5],
    ['82,5', 82.5],
    ['82.', 82],
    ['1,200', 1200],
    ['65.125', 65.125],
  ])('reads %s as a floor area', (raw, value) => {
    expect(readNumber(raw, decimal)).toEqual({ status: 'ok', value });
  });

  it('takes nothing, and nought, to mean no limit', () => {
    expect(readNumber('  ', whole)).toEqual({ status: 'empty' });
    expect(readNumber('0', whole)).toEqual({ status: 'empty' });
  });

  it('does not guess at what is not a number', () => {
    expect(readNumber('abc', whole).status).toBe('invalid');
    expect(readNumber('2.5', whole).status).toBe('invalid');
    expect(readNumber('-5', whole).status).toBe('invalid');
  });

  it('tells a number outside the limits from one that is not a number', () => {
    const rooms = { integer: true, min: 1, max: 10 };
    expect(readNumber('10', rooms)).toEqual({ status: 'ok', value: 10 });
    expect(readNumber('11', rooms).status).toBe('out-of-range');
    expect(readNumber('199', { integer: true, min: 1850 }).status).toBe('out-of-range');
  });
});
