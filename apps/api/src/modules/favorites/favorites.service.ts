/**
 * Saved listings.
 *
 * Separate from the interaction stream on purpose. An interaction is evidence
 * about a ranking, is append-only and may have no subject; a favourite is the
 * account's own list, which it can change and expects to find again.
 */
import { Injectable, NotFoundException } from '@nestjs/common';
import type { FavoriteList, Locale } from '@smartestate/contracts';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.js';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';
import { toListingSummary } from '../listings/listing.mapper.js';
import { can } from '../listings/listing.policy.js';
import { ListingsRepository } from '../listings/listings.repository.js';
import { subjectOf } from '../listings/listings.service.js';

@Injectable()
export class FavoritesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly listings: ListingsRepository,
  ) {}

  async list(user: AuthenticatedUser, locale: Locale): Promise<FavoriteList> {
    const saved = await this.prisma.favorite.findMany({
      where: { userId: user.id },
      orderBy: [{ createdAt: 'desc' }, { listingId: 'desc' }],
      select: { listingId: true },
    });
    const rows = new Map(
      (await this.listings.findRowsByIds(saved.map((entry) => entry.listingId))).map((row) => [
        row.id,
        row,
      ]),
    );
    const visible = saved
      .map((entry) => rows.get(entry.listingId))
      .filter((row) => row !== undefined)
      .filter((row) => can(user, 'view', subjectOf(row)).allowed);
    const ids = visible.map((row) => row.id);
    const [translations, thumbnails] = await Promise.all([
      this.listings.findTranslations(ids),
      this.listings.findThumbnails(ids),
    ]);
    return {
      items: visible.map((row) =>
        toListingSummary(
          row,
          translations.filter((t) => t.listingId === row.id),
          thumbnails.find((m) => m.listingId === row.id),
          locale,
        ),
      ),
      unavailableCount: saved.length - visible.length,
    };
  }

  /** Idempotent: saving twice keeps the first save and its place in the list. */
  async add(user: AuthenticatedUser, listingId: string): Promise<void> {
    const row = await this.listings.findRowById(listingId);
    // Same answer as the detail page, so this cannot be used to probe for drafts.
    if (row === undefined || !can(user, 'view', subjectOf(row)).allowed) {
      throw new NotFoundException({ message: 'Listing not found', code: 'NOT_FOUND' });
    }
    await this.prisma.favorite.createMany({
      data: [{ userId: user.id, listingId }],
      skipDuplicates: true,
    });
  }

  /** Idempotent, and works for a listing that has since been withdrawn. */
  async remove(user: AuthenticatedUser, listingId: string): Promise<void> {
    await this.prisma.favorite.deleteMany({ where: { userId: user.id, listingId } });
  }
}
