import type { FavoriteList, ListingsPage } from '@smartestate/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerUser, startTestApp, type TestApp, type TestSession } from './setup/test-app.js';

describe('favorites', () => {
  let app: TestApp;
  let ids: string[];

  beforeAll(async () => {
    app = await startTestApp();
    // Other files publish listings into this database, some without a Russian text.
    const page = (
      await app.request('GET', '/api/listings?limit=50&locale=ru')
    ).json<ListingsPage>();
    ids = page.items.filter((item) => item.locale === 'ru').map((item) => item.id);
  });

  afterAll(async () => {
    await app.close();
  });

  const save = async (session: TestSession, id: string | undefined): Promise<number> =>
    (await app.request('PUT', `/api/favorites/${String(id)}`, { token: session.accessToken }))
      .statusCode;
  const list = async (session: TestSession, query = ''): Promise<FavoriteList> =>
    (
      await app.request('GET', `/api/favorites${query}`, { token: session.accessToken })
    ).json<FavoriteList>();

  it('needs an account', async () => {
    expect((await app.request('GET', '/api/favorites')).statusCode).toBe(401);
    expect((await app.request('PUT', `/api/favorites/${String(ids[0])}`)).statusCode).toBe(401);
  });

  it('keeps each account’s list, latest first, and tolerates repeats', async () => {
    const ani = await registerUser(app);
    const other = await registerUser(app);
    expect(await list(ani)).toEqual({ items: [], unavailableCount: 0 });

    expect(await save(ani, ids[0])).toBe(204);
    expect(await save(ani, ids[1])).toBe(204);
    expect(await save(ani, ids[0])).toBe(204);
    expect((await list(ani)).items.map((item) => item.id)).toEqual([ids[1], ids[0]]);
    expect((await list(other)).items).toEqual([]);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const removed = await app.request('DELETE', `/api/favorites/${String(ids[1])}`, {
        token: ani.accessToken,
      });
      expect(removed.statusCode).toBe(204);
    }
    expect((await list(ani)).items.map((item) => item.id)).toEqual([ids[0]]);
  });

  it('answers in the language asked for', async () => {
    const session = await registerUser(app);
    await save(session, ids[0]);
    expect((await list(session, '?locale=ru')).items[0]?.locale).toBe('ru');
  });

  it('refuses what is not there', async () => {
    const session = await registerUser(app);
    expect(await save(session, '018f6d3e-7b6c-7c3a-9a0e-1f2b3c4d5e6f')).toBe(404);
    expect(await save(session, 'not-an-id')).toBe(400);
  });

  it('counts a withdrawn listing instead of dropping it, and will not save a new one', async () => {
    const session = await registerUser(app);
    const late = await registerUser(app);
    const id = String(ids[2]);
    await save(session, id);
    await app.prisma().listing.update({ where: { id }, data: { status: 'ARCHIVED' } });
    try {
      expect(await list(session)).toEqual({ items: [], unavailableCount: 1 });
      expect(await save(late, id)).toBe(404);
    } finally {
      await app.prisma().listing.update({ where: { id }, data: { status: 'PUBLISHED' } });
    }
    expect((await list(session)).items).toHaveLength(1);
  });
});
