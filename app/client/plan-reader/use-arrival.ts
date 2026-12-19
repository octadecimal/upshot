import { useEffect, useLayoutEffect, useRef } from "react";
import { NavigationType, useLocation, useNavigationType } from "react-router";

/**
 * Brings the person to the place that the address names, once the text is there. Going back or loading the page
 * again returns to where they were. `aim` is the ID of an element, and `null` stays at the top.
 */
export function useArrival(isReady: boolean, aim: string | null): void {
  const { key, hash } = useLocation();
  const type = useNavigationType();
  const last = useRef<{ key: string; aim: string | null } | null>(null);
  useSavedPlace(isReady, key);
  useEffect(() => {
    const earlier = last.current;
    if (!isReady || earlier?.key === key) return;
    last.current = { key, aim };
    if (type === NavigationType.Pop) {
      // Inside one plan the router does this by itself.
      const saved = earlier === null ? savedPlace(key) : null;
      if (saved !== null) scrollTo({ top: saved, behavior: "instant" });
      if (saved !== null || earlier !== null) return;
    }
    // Opening or closing comments is a new address with the same aim.
    if (aim === null || (aim === earlier?.aim && hash === "")) return;
    const target = document.getElementById(aim);
    target?.scrollIntoView({ block: "start", behavior: "instant" });
    if (target?.tabIndex === -1) target.focus({ preventScroll: true });
  }, [isReady, key, hash, aim, type]);
}

/** Only a number for each step in the browser's history, for as long as the tab is open. A tab's first step always has the same key. */
const name = (key: string) => `upshot.reading.${key} ${location.pathname}${location.search}`;

// A page that was opened by its address begins there, also when this tab had the same address before.
const [opening] = performance.getEntriesByType("navigation");
if (opening instanceof PerformanceNavigationTiming && opening.type === "navigate") sessionStorage.removeItem(name("default"));

function savedPlace(key: string): number | null {
  const saved = sessionStorage.getItem(name(key));
  return saved === null ? null : Number(saved);
}

function useSavedPlace(isReady: boolean, key: string): void {
  useLayoutEffect(() => {
    if (!isReady) return;
    // When this ends, the address and the bar above the text are already those of the next screen.
    const item = name(key);
    let place = scrollY;
    const note = () => { place = scrollY; };
    const save = () => {
      try {
        sessionStorage.setItem(item, String(place));
      } catch {
        // Without room the plan opens at its top.
      }
    };
    addEventListener("scroll", note, { passive: true });
    addEventListener("pagehide", save);
    return () => {
      removeEventListener("scroll", note);
      removeEventListener("pagehide", save);
      save();
    };
  }, [isReady, key]);
}
