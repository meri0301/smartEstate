import { describe, expect, it } from 'vitest';
import { authPath, resolveNext } from './next-path.js';

describe('authPath', () => {
  it('remembers the page and its query', () => {
    const path = authPath('sign-in', 'en', { pathname: '/en/listings', search: '?rooms=2' });
    expect(path).toBe('/en/sign-in?next=%2Fen%2Flistings%3Frooms%3D2');
  });

  it('does not count the landing page as somewhere to return to', () => {
    expect(authPath('register', 'en', { pathname: '/en', search: '' })).toBe('/en/register');
  });

  it('carries the destination across from the other auth page', () => {
    const from = { pathname: '/en/sign-in', search: '?next=%2Fen%2Fpicks' };
    expect(authPath('register', 'en', from)).toBe('/en/register?next=%2Fen%2Fpicks');
    expect(authPath('register', 'en', { pathname: '/en/sign-in', search: '' })).toBe(
      '/en/register',
    );
  });
});

describe('resolveNext', () => {
  it('goes home, or where the page suggests, when there is nowhere to return to', () => {
    expect(resolveNext(null, 'ru')).toBe('/ru');
    expect(resolveNext(null, 'ru', 'picks')).toBe('/ru/picks');
  });

  it('returns in the language being read now, keeping the query', () => {
    expect(resolveNext('/en/listings?rooms=2', 'hy')).toBe('/hy/listings?rooms=2');
  });

  it('never leaves the site', () => {
    for (const next of [
      'https://evil.example/a',
      '//evil.example',
      '/\\evil.example',
      'javascript:x',
    ]) {
      const resolved = new URL(resolveNext(next, 'en'), 'http://localhost');
      expect(resolved.origin, next).toBe('http://localhost');
      expect(resolved.pathname.startsWith('/en/'), next).toBe(true);
    }
  });

  it('does not return to an auth page', () => {
    expect(resolveNext('/en/register', 'en')).toBe('/en');
  });
});
