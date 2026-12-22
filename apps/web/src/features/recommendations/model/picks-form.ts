import {
  preferenceProfileSchema,
  preferenceWeightsSchema,
  RANKING_CRITERIA,
  type PreferencesBody,
  type PreferenceWeights,
  type Profile,
} from '@smartestate/contracts';

/** What the picks page asks: the part of a buyer's preferences it can edit. */
export interface PicksForm {
  budgetAmd: number;
  roomsMin: number;
  districts: string[];
  weights: PreferenceWeights;
}

/**
 * How much a criterion can matter, as five named steps.
 *
 * The steps contain every default weight exactly, so a reader who touches
 * nothing sees the ranking's real starting point rather than a rounded one.
 */
export const IMPORTANCE_LEVELS = [
  { key: 'none', weight: 0 },
  { key: 'little', weight: 0.4 },
  { key: 'some', weight: 0.6 },
  { key: 'important', weight: 0.8 },
  { key: 'very', weight: 1 },
] as const;

const ROOMS_MAX = 10;

export const DEFAULT_PICKS_FORM: PicksForm = {
  budgetAmd: 60_000_000,
  roomsMin: 2,
  districts: [],
  weights: preferenceWeightsSchema.parse({}),
};

function nearestLevel(weight: number): number {
  return IMPORTANCE_LEVELS.reduce<number>(
    (best, level) =>
      Math.abs(level.weight - weight) < Math.abs(best - weight) ? level.weight : best,
    0,
  );
}

/** Saved preferences as the form shows them, or null if none were ever saved. */
export function formFromProfile(profile: Profile | null): PicksForm | null {
  if (!profile?.onboardingCompletedAt) {
    return null;
  }
  const weights = { ...DEFAULT_PICKS_FORM.weights };
  for (const criterion of RANKING_CRITERIA) {
    const saved = profile.priorities[criterion];
    if (saved !== undefined) {
      weights[criterion] = nearestLevel(saved);
    }
  }
  return {
    budgetAmd: profile.budgetMaxAmd ?? DEFAULT_PICKS_FORM.budgetAmd,
    roomsMin:
      profile.preferredRooms.length > 0
        ? Math.min(...profile.preferredRooms)
        : DEFAULT_PICKS_FORM.roomsMin,
    districts: profile.preferredDistricts,
    weights,
  };
}

/**
 * The form as the API stores it.
 *
 * Saving replaces the whole set, so what this page does not ask about is
 * carried over from the profile instead of being erased by it.
 */
export function preferencesFromForm(form: PicksForm, profile: Profile | null): PreferencesBody {
  const budgetMaxAmd = Math.max(0, Math.round(form.budgetAmd));
  const roomsMin = Math.min(ROOMS_MAX, Math.max(1, Math.round(form.roomsMin)));
  const budgetMinAmd = profile?.budgetMinAmd ?? null;
  return {
    budgetMinAmd: budgetMinAmd !== null && budgetMinAmd > budgetMaxAmd ? null : budgetMinAmd,
    budgetMaxAmd,
    // "At least two" is every count from two up.
    preferredRooms: Array.from({ length: ROOMS_MAX - roomsMin + 1 }, (_, i) => roomsMin + i),
    preferredDistricts: [...form.districts].sort(),
    priorities: { ...form.weights },
    commuteAnchor: profile?.commuteAnchor ?? null,
  };
}

/** Whether saving the form would change nothing. */
export function isSaved(form: PicksForm, saved: PicksForm | null): boolean {
  return (
    saved !== null &&
    form.budgetAmd === saved.budgetAmd &&
    form.roomsMin === saved.roomsMin &&
    [...form.districts].sort().join() === [...saved.districts].sort().join() &&
    RANKING_CRITERIA.every((criterion) => form.weights[criterion] === saved.weights[criterion])
  );
}

const DRAFT_KEY = 'se-picks-draft';

/** Keeps the answers through a trip to the sign-in page, in this tab only. */
export function storeDraft(form: PicksForm): void {
  try {
    globalThis.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(form));
  } catch {
    // Blocked storage costs the reader some retyping, not the page.
  }
}

export function readDraft(): PicksForm | null {
  try {
    const raw = globalThis.sessionStorage.getItem(DRAFT_KEY);
    const parsed = preferenceProfileSchema.safeParse(JSON.parse(raw ?? 'null'));
    if (!parsed.success) {
      return null;
    }
    const { budgetAmd, roomsMin, districts, weights } = parsed.data;
    return { budgetAmd, roomsMin, districts, weights };
  } catch {
    return null;
  }
}

export function clearDraft(): void {
  try {
    globalThis.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing was stored either.
  }
}
