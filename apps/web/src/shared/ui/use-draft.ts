import { useState } from 'react';

export interface Draft<T> {
  draft: T;
  setDraft: (next: T) => void;
  /**
   * Says that this draft is what has just been handed on, so that its arrival
   * back from outside does not overwrite whatever has been typed since.
   */
  handOn: (key: string) => void;
}

/**
 * Text being typed into a control whose real value lives in the URL.
 *
 * The two have to be allowed to differ: "82." is not a number yet, and a price
 * half-typed is not a search anybody asked for. But when the URL changes for any
 * other reason (the back button, a chip removed, a shared link) the control has
 * to follow it. `key` identifies the outside value; a change to it that this
 * draft did not cause replaces the draft with `initial`.
 */
export function useDraft<T>(key: string, initial: T): Draft<T> {
  const [draft, setDraft] = useState(initial);
  const [seen, setSeen] = useState(key);
  const [handedOn, setHandedOn] = useState(key);

  // Adjusted during render, as React recommends over an effect, so the stale
  // text is never painted.
  if (key !== seen) {
    setSeen(key);
    if (key !== handedOn) {
      setDraft(initial);
      setHandedOn(key);
    }
  }

  return { draft, setDraft, handOn: setHandedOn };
}
