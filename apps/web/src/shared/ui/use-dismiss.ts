import { useEffect, useRef, type RefObject } from 'react';

/**
 * Closing something that opened over the page: Escape, or a press anywhere
 * outside it. Escape also returns focus to the control marked `aria-expanded`,
 * so a keyboard reader is left where they were rather than at the top.
 */
export function useDismiss<T extends HTMLElement>(
  isOpen: boolean,
  onDismiss: () => void,
): RefObject<T | null> {
  const ref = useRef<T>(null);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        ref.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();
        onDismiss();
      }
    };
    const onPointerDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && ref.current?.contains(event.target) === false) {
        onDismiss();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isOpen, onDismiss]);

  return ref;
}
