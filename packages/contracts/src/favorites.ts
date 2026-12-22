/** Listings an account has kept, so they can be found again from any device. */
import { z } from 'zod';
import { listingSummarySchema } from './listings.js';

export const favoriteListSchema = z.object({
  /** Most recently saved first. */
  items: z.array(listingSummarySchema),
  /**
   * Saved listings that are no longer public. Counted rather than left out in
   * silence, because a flat that vanishes from a saved list looks like a bug.
   */
  unavailableCount: z.number().int().min(0),
});
export type FavoriteList = z.infer<typeof favoriteListSchema>;
