const KEY = 'se-pending-favorite';

/**
 * The listing a visitor tried to save before signing in.
 *
 * Remembered for this tab only, so that signing in finishes what the click
 * started instead of making the reader find the listing and click again.
 */
export function rememberPending(listingId: string): void {
  try {
    globalThis.sessionStorage.setItem(KEY, listingId);
  } catch {
    // Blocked storage costs one more click after signing in.
  }
}

/** Reads and forgets it, so it can only ever be acted on once. */
export function takePending(): string | null {
  try {
    const listingId = globalThis.sessionStorage.getItem(KEY);
    globalThis.sessionStorage.removeItem(KEY);
    return listingId;
  } catch {
    return null;
  }
}
