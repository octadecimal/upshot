import { type MouseEvent, useEffect, useRef } from "react";
import { NavigationType, useLocation, useNavigationType } from "react-router";

/**
 * Keeps the keyboard and a screen reader where the person is. A new screen starts at its title, and going back
 * returns to the link that led away. Returns what the shell calls for each press, to remember that link.
 */
export function useFocusAfterNavigation(): (event: MouseEvent) => void {
  const { key } = useLocation();
  const type = useNavigationType();
  const leftBy = useRef(new Map<string, string>());
  const last = useRef(key);
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    // What has the focus, such as a tab in the bar, may still be on the new screen. A sheet takes it for itself.
    if (document.activeElement !== document.body) return;
    const href = type === NavigationType.Pop ? leftBy.current.get(key) : undefined;
    const link = [...document.querySelectorAll<HTMLElement>("main a")].find((one) => one.getAttribute("href") === href);
    (link ?? document.querySelector("h1"))?.focus({ preventScroll: true });
  }, [key, type]);
  return ({ target }) => {
    const href = target instanceof Element ? target.closest("a")?.getAttribute("href") : null;
    if (href != null) leftBy.current.set(key, href);
  };
}
