import { type RefObject, useEffect, useRef, useState } from "react";

/** How long the view of everything waits for the kept items before it draws. A normal read ends well within it. */
const WAIT = 200;
/** What shows that the person has taken over the page. */
const PERSON = ["wheel", "touchstart", "pointerdown", "keydown", "focusin"] as const;

/** Whether the first drawing still waits, so that the rows are drawn once and nothing moves a moment later. */
export function useFirstWait(isAwaited: boolean): boolean {
  const [isOver, setOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => { setOver(true); }, WAIT);
    return () => { clearTimeout(timer); };
  }, []);
  return isAwaited && !isOver;
}

/**
 * Brings the selected row back into view once, when rows that came late have moved it. A row is selected from the start by a
 * link. It stays where it is after the person has scrolled, pressed or moved the focus.
 */
export function useShowAgain(row: RefObject<HTMLElement | null>, isSelected: boolean, isPending: boolean): void {
  const watch = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    if (isSelected && isPending) {
      watch.current ??= watchPerson();
      return;
    }
    const isTouched = watch.current?.();
    watch.current = null;
    if (isSelected && isTouched === false) row.current?.scrollIntoView({ block: "nearest" });
  }, [row, isSelected, isPending]);
  useEffect(() => () => {
    watch.current?.();
    watch.current = null;
  }, []);
}

/** Watches for the person. The answer stops watching, and says whether they did anything. */
function watchPerson(): () => boolean {
  let isTouched = false;
  const touch = () => { isTouched = true; };
  for (const name of PERSON) addEventListener(name, touch, { capture: true, passive: true });
  return () => {
    for (const name of PERSON) removeEventListener(name, touch, { capture: true });
    return isTouched;
  };
}
